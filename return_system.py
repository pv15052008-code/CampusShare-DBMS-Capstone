
import sqlite3
import json
from urllib.parse import urlparse, parse_qs
from contextlib import closing


def install_return_system(handler, db_path):

    # Create the new table without deleting existing data.

    with closing(sqlite3.connect(db_path)) as db:
        db.execute("PRAGMA foreign_keys = ON")

        db.execute("""
            CREATE TABLE IF NOT EXISTS Return_Request (
                Request_ID INTEGER PRIMARY KEY AUTOINCREMENT,
                Booking_ID INTEGER NOT NULL UNIQUE,
                Requested_At DATETIME DEFAULT CURRENT_TIMESTAMP,
                Request_Status TEXT NOT NULL DEFAULT 'Pending'
                    CHECK (
                        Request_Status IN
                        ('Pending', 'Approved', 'Rejected')
                    ),
                Processed_At DATETIME,
                FOREIGN KEY (Booking_ID)
                    REFERENCES Booking(Booking_ID)
                    ON DELETE CASCADE
            )
        """)

        db.commit()

    original_get = handler.do_GET
    original_post = handler.do_POST
    original_update = handler._api_update_booking_status

    def connect():
        db = sqlite3.connect(db_path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        return db

    def reply(self, success, message, code=200, **extra):
        return self._send_json({
            "success": success,
            "message": message,
            **extra
        }, code)

    def authenticate(db, body, role):

        table = "Admin" if role == "admin" else "Student"

        email = str(body.get("email", "")).strip().lower()
        password = str(body.get("password", "")).strip()

        if not email or not password:
            raise ValueError("Enter your login credentials.")

        user = db.execute(
            f"""
            SELECT * FROM {table}
            WHERE LOWER(Email) = ? AND Password = ?
            """,
            (email, password)
        ).fetchone()

        if not user:
            raise PermissionError("Invalid login credentials.")

        return user

    # Student submits a return request.

    def request_return(self, body):

        try:
            booking_id = int(body.get("booking_id", 0))

            with closing(connect()) as db:

                with db:

                    db.execute("BEGIN IMMEDIATE")

                    user = authenticate(db, body, "student")

                    booking = db.execute("""
                        SELECT * FROM Booking
                        WHERE Booking_ID = ?
                          AND Student_ID = ?
                          AND Borrower_Type = 'Student'
                          AND Booking_Status = 'Approved'
                    """, (
                        booking_id,
                        user["Student_ID"]
                    )).fetchone()

                    if not booking:
                        raise ValueError(
                            "No matching approved booking found."
                        )

                    existing = db.execute("""
                        SELECT * FROM Return_Request
                        WHERE Booking_ID = ?
                    """, (booking_id,)).fetchone()

                    if existing:

                        if existing["Request_Status"] == "Pending":
                            raise ValueError(
                                "Return request already submitted."
                            )

                        if existing["Request_Status"] == "Approved":
                            raise ValueError(
                                "Resource already returned."
                            )

                        db.execute("""
                            UPDATE Return_Request
                            SET Request_Status = 'Pending',
                                Requested_At = CURRENT_TIMESTAMP,
                                Processed_At = NULL
                            WHERE Booking_ID = ?
                        """, (booking_id,))

                    else:

                        db.execute("""
                            INSERT INTO Return_Request
                            (Booking_ID, Request_Status)
                            VALUES (?, 'Pending')
                        """, (booking_id,))

            return reply(
                self, True,
                "Return request submitted. Awaiting admin approval."
            )

        except PermissionError as error:
            return reply(self, False, str(error), 403)

        except (ValueError, TypeError) as error:
            return reply(self, False, str(error), 400)

        except sqlite3.Error:
            return reply(self, False, "Database error.", 500)

    # Admin approves or rejects a return request.

    def process_return(self, body):

        try:

            booking_id = int(body.get("booking_id", 0))
            action = body.get("action")

            if action not in ["Approved", "Rejected"]:
                raise ValueError("Invalid return action.")

            with closing(connect()) as db:

                with db:

                    db.execute("BEGIN IMMEDIATE")

                    authenticate(db, body, "admin")

                    request = db.execute("""
                        SELECT
                            RR.Request_ID,
                            B.Resource_ID,
                            B.Booking_Status
                        FROM Return_Request RR
                        JOIN Booking B
                        ON RR.Booking_ID = B.Booking_ID
                        WHERE RR.Booking_ID = ?
                          AND RR.Request_Status = 'Pending'
                    """, (booking_id,)).fetchone()

                    if not request:
                        raise ValueError(
                            "No pending return request found."
                        )

                    if request["Booking_Status"] != "Approved":
                        raise ValueError(
                            "Booking is no longer active."
                        )

                    db.execute("""
                        UPDATE Return_Request
                        SET Request_Status = ?,
                            Processed_At = CURRENT_TIMESTAMP
                        WHERE Booking_ID = ?
                    """, (action, booking_id))

                    if action == "Approved":

                        db.execute("""
                            UPDATE Booking
                            SET Booking_Status = 'Returned'
                            WHERE Booking_ID = ?
                        """, (booking_id,))

                        active = db.execute("""
                            SELECT COUNT(*)
                            FROM Booking
                            WHERE Resource_ID = ?
                              AND Booking_Status = 'Approved'
                        """, (
                            request["Resource_ID"],
                        )).fetchone()[0]

                        if active == 0:

                            db.execute("""
                                UPDATE Resource
                                SET Availability_Status = 'Available'
                                WHERE Resource_ID = ?
                            """, (
                                request["Resource_ID"],
                            ))

            return reply(
                self, True,
                "Return request " + action.lower() + "."
            )

        except PermissionError as error:
            return reply(self, False, str(error), 403)

        except (ValueError, TypeError) as error:
            return reply(self, False, str(error), 400)

        except sqlite3.Error:
            return reply(self, False, "Database error.", 500)

    # Read return request statuses.

    def get_returns(self, params):

        student_id = params.get("student_id", [""])[0]

        query = """
            SELECT
                RR.Request_ID,
                RR.Booking_ID,
                RR.Request_Status,
                RR.Requested_At,
                RR.Processed_At,
                B.Student_ID,
                B.Booking_Status
            FROM Return_Request RR
            JOIN Booking B
                ON RR.Booking_ID = B.Booking_ID
            WHERE B.Borrower_Type = 'Student'
        """

        values = []

        if student_id:
            query += " AND B.Student_ID = ?"
            values.append(student_id)

        query += " ORDER BY RR.Request_ID DESC"

        try:

            with closing(connect()) as db:

                records = [
                    dict(row)
                    for row in db.execute(query, values)
                ]

            return reply(
                self, True, "Return requests loaded.",
                requests=records
            )

        except sqlite3.Error:
            return reply(self, False, "Database error.", 500)

    # Prevent the old direct-return route from bypassing approval.

    def protected_update(self, body):

        if body.get("status") == "Returned":

            return reply(
                self, False,
                "Use the admin return approval system.",
                403
            )

        return original_update(self, body)

    # Extend existing API routes.

    def new_get(self):

        parsed = urlparse(self.path)

        if parsed.path == "/api/returns":

            return get_returns(
                self,
                parse_qs(parsed.query)
            )

        return original_get(self)

    def new_post(self):

        path = urlparse(self.path).path

        if path == "/api/returns/request":

            return request_return(
                self, self._read_body_json()
            )

        if path == "/api/returns/process":

            return process_return(
                self, self._read_body_json()
            )

        return original_post(self)

    handler.do_GET = new_get
    handler.do_POST = new_post
    handler._api_update_booking_status = protected_update

    print("[DB] Return approval system initialized.")
