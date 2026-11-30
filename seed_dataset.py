import sqlite3
import random
import secrets
from pathlib import Path
from datetime import date, timedelta, datetime

DB = Path(__file__).resolve().parent / 'database' / 'campus_share.db'
PREFIX = 'CampusShare Demo | '
rng = random.Random(2026)
first = 'Aarav Vivaan Aditya Arjun Sai Ishaan Rohan Kabir Ananya Diya Kavya Meera Riya Aditi Nisha Priya Neha Isha Rahul Karan'.split()
last = 'Sharma Verma Singh Gupta Yadav Mehta Joshi Rao Patel Kumar Jain Saini'.split()
branches = ['CSE', 'ECE', 'ME', 'CE', 'IT', 'EEE']
catalog = {
 'Electronics': ['Arduino Uno', 'ESP32 board', 'Raspberry Pi'],
 'Programming Books': ['Java programming', 'Python handbook', 'Data structures textbook'],
 'Computer Accessories': ['USB keyboard', 'Wireless mouse', 'Webcam'],
 'Laboratory Equipment': ['Digital multimeter', 'Breadboard kit', 'Oscilloscope'],
 'Sports Equipment': ['Football', 'Badminton racket', 'Basketball'],
 'Stationery': ['Scientific calculator', 'Drawing kit', 'Geometry box'],
 'Engineering Tools': ['Vernier caliper', 'Screwdriver set', 'Micrometer'],
 'Photography': ['Digital camera', 'Tripod', 'Camera light'],
 'Audio Equipment': ['Microphone', 'Headphones', 'Audio interface'],
 'Project Components': ['Sensor kit', 'DC motor kit', 'LED kit'],
 'Networking': ['Wi-Fi router', 'Ethernet cable kit', 'Network switch'],
 'Academic Books': ['DBMS textbook', 'Engineering mathematics', 'Physics textbook'],
 'Art and Craft': ['Painting kit', 'Brush set', 'Sketching kit'],
 'Event Equipment': ['Portable speaker', 'Extension board', 'Display stand'],
 'Presentation Equipment': ['Projector', 'Presentation remote', 'Projection screen'],
}

def main():
    if not DB.is_file():
        raise SystemExit(f'Database not found: {DB}. Run CampusShare first.')
    db = sqlite3.connect(DB, timeout=15)
    try:
        db.execute('PRAGMA foreign_keys = ON')
        if db.execute("SELECT 1 FROM Student WHERE Email LIKE 'campusshare.demo.student.%@example.com' LIMIT 1").fetchone() or db.execute('SELECT 1 FROM Resource WHERE Resource_Name LIKE ? LIMIT 1', (PREFIX+'%',)).fetchone():
            print('Demo dataset already exists or was partially retained. No changes made.')
            return
        backup = DB.with_name('campus_share_backup_' + datetime.now().strftime('%Y%m%d_%H%M%S_%f') + '.db')
        with sqlite3.connect(backup) as target:
            db.backup(target)
        print('Backup:', backup)
        db.execute('BEGIN IMMEDIATE')
        students, faculty, resources = [], [], []
        for i in range(1, 201):
            cur = db.execute('INSERT INTO Student (Name, Email, Password, Branch, Year) VALUES (?, ?, ?, ?, ?)', (f'{first[(i-1)%20]} {last[(i-1)//20]}', f'campusshare.demo.student.{i:03}@example.com', secrets.token_urlsafe(32), rng.choice(branches), rng.randint(1,4)))
            students.append(cur.lastrowid)
        for i in range(1, 41):
            cur = db.execute('INSERT INTO Faculty (Name, Email, Password, Department, Designation) VALUES (?, ?, ?, ?, ?)', (f'Dr. {first[(i-1)%20]} {last[10+(i-1)//20]}', f'campusshare.demo.faculty.{i:03}@example.com', secrets.token_urlsafe(32), rng.choice(branches), rng.choice(['Assistant Professor','Associate Professor','Professor'])))
            faculty.append(cur.lastrowid)
        new_categories = 0
        for category, items in catalog.items():
            cur = db.execute('INSERT OR IGNORE INTO Category (Category_Name) VALUES (?)', (category,))
            new_categories += cur.rowcount
            cid = db.execute('SELECT Category_ID FROM Category WHERE Category_Name = ?', (category,)).fetchone()[0]
            for i in range(20):
                role = rng.choice(['Student','Student','Faculty'])
                owner = rng.choice(students if role == 'Student' else faculty)
                item = items[i % len(items)]
                cur = db.execute('INSERT INTO Resource (Resource_Name, Category_ID, Description, Owner_ID, Owner_Type, Availability_Status) VALUES (?, ?, ?, ?, ?, ?)', (f'{PREFIX}{item} #{i+1:02}', cid, f'{item} for campus coursework and activities. Fictional demonstration inventory.', owner, role, 'Available'))
                resources.append((cur.lastrowid, owner, role))
        rng.shuffle(resources)
        today = date.today()
        def booking(resource, status, start, end):
            rid, owner, role = resource
            borrower = rng.choice([s for s in students if role != 'Student' or s != owner])
            db.execute('INSERT INTO Booking (Student_ID, Borrower_Type, Resource_ID, Booking_Date, Return_Date, Booking_Status) VALUES (?, ?, ?, ?, ?, ?)', (borrower, 'Student', rid, start.isoformat(), end.isoformat(), status))
        for i in range(250):
            end = today - timedelta(days=rng.randint(15,120))
            booking(resources[i], 'Returned', end-timedelta(days=rng.randint(1,7)), end)
        for resource in resources[:100]:
            booking(resource, 'Approved', today-timedelta(days=rng.randint(0,5)), today+timedelta(days=rng.randint(1,14)))
            db.execute("UPDATE Resource SET Availability_Status='Booked' WHERE Resource_ID=?", (resource[0],))
        for resource in resources[100:200]:
            booking(resource, 'Pending', today, today+timedelta(days=rng.randint(1,14)))
        for resource in resources[200:250]:
            start = today-timedelta(days=rng.randint(1,10))
            booking(resource, 'Rejected', start, start+timedelta(days=7))
        for resource in resources[250:270]:
            db.execute("UPDATE Resource SET Availability_Status='Maintenance' WHERE Resource_ID=?", (resource[0],))
        violations = db.execute('PRAGMA foreign_key_check').fetchall()
        if violations:
            raise RuntimeError(f'Foreign key violations: {violations[:5]}')
        db.commit()
        print(f'Added 200 students, 40 faculty, {new_categories} categories, 300 resources, 500 bookings.')
        for table in ('Student','Faculty','Admin','Category','Resource','Booking'):
            print(f'{table}: {db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]} total')
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

if __name__ == '__main__':
    main()
