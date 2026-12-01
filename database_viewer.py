
import sqlite3
import html
import os
import hmac
import base64
from urllib.parse import urlparse, parse_qs

TABLES = {
    "Student": "Student_ID, Name, Branch, Year",
    "Faculty": "Faculty_ID, Name, Department, Designation",
    "Category": "Category_ID, Category_Name",
    "Resource": "*",
    "Booking": "*"
}


def install_viewer(handler, db_path):
    original_get = handler.do_GET

    def do_GET(self):
        parsed = urlparse(self.path)

        if parsed.path != "/database-viewer":
            return original_get(self)

        password = os.environ.get("DB_VIEWER_PASSWORD", "")

        if not password:
            return self.send_error(503, "Viewer password not configured")

        expected = "Basic " + base64.b64encode(
            ("admin:" + password).encode()
        ).decode()

        supplied = self.headers.get("Authorization", "")

        if not hmac.compare_digest(supplied.encode(), expected.encode()):
            self.send_response(401)
            self.send_header(
                "WWW-Authenticate",
                'Basic realm="CampusShare Database"'
            )
            self.end_headers()
            return

        params = parse_qs(parsed.query)
        table = params.get("table", ["Resource"])[0]

        if table not in TABLES:
            return self.send_error(400, "Invalid table")

        try:
            conn = sqlite3.connect(db_path)
            conn.execute("PRAGMA query_only = ON")

            cursor = conn.execute(
                f"SELECT {TABLES[table]} FROM {table} "
                "ORDER BY 1 DESC"
            )

            columns = [col[0] for col in cursor.description]
            rows = cursor.fetchall()
            conn.close()

        except sqlite3.Error:
            return self.send_error(500, "Database unavailable")

        def safe(value):
            return html.escape(str(value if value is not None else ""))

        tabs = "".join(
            f'<a class="tab {"active" if t == table else ""}" '
            f'href="?table={t}">{t}</a>'
            for t in TABLES
        )

        headings = "".join(
            f"<th>{safe(col)}</th>" for col in columns
        )

        records = "".join(
            "<tr>" + "".join(
                f"<td>{safe(value)}</td>" for value in row
            ) + "</tr>"
            for row in rows
        )

        page = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport"
                  content="width=device-width, initial-scale=1">
            <meta http-equiv="refresh" content="5">
            <title>CampusShare Database</title>
            <style>
                * {{ box-sizing: border-box; }}
                body {{
                    font-family: Arial, sans-serif;
                    background: #f1f5f9;
                    color: #172033;
                    margin: 0;
                    padding: 30px;
                }}
                h1 {{ margin-bottom: 8px; }}
                .subtitle {{ color: #64748b; }}
                .tabs {{
                    display: flex;
                    flex-wrap: wrap;
                    gap: 10px;
                    margin: 25px 0;
                }}
                .tab {{
                    padding: 12px 20px;
                    background: white;
                    border-radius: 8px;
                    text-decoration: none;
                    color: #334155;
                }}
                .active {{
                    background: #2563eb;
                    color: white;
                }}
                .panel {{
                    background: white;
                    padding: 22px;
                    border-radius: 12px;
                    overflow-x: auto;
                }}
                table {{
                    border-collapse: collapse;
                    width: 100%;
                    font-size: 14px;
                }}
                th, td {{
                    padding: 13px;
                    border: 1px solid #e2e8f0;
                    text-align: left;
                }}
                th {{
                    background: #172033;
                    color: white;
                }}
                tr:nth-child(even) {{
                    background: #f8fafc;
                }}
                tr:hover {{ background: #dbeafe; }}
                .live {{ color: #15803d; }}
                button {{
                    padding: 10px 18px;
                    background: #2563eb;
                    color: white;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                }}
            </style>
        </head>
        <body>
            <h1>CampusShare Database Viewer</h1>
            <p class="subtitle">
                SQLite | Live Backend | Read Only
            </p>

            <p class="live">
                ● Live database — refreshes every 5 seconds
            </p>

            <div class="tabs">{tabs}</div>

            <div class="panel">
                <h2>{safe(table)} Table</h2>
                <p>Total Records: {len(rows)}</p>

                <button onclick="location.reload()">
                    Refresh Database
                </button>

                <br><br>

                <table>
                    <thead><tr>{headings}</tr></thead>
                    <tbody>{records}</tbody>
                </table>
            </div>
        </body>
        </html>
        """

        content = page.encode("utf-8")

        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    handler.do_GET = do_GET
