import sqlite3, os, json
from datetime import date

def install(handler, path):
    def connect():
        c=sqlite3.connect(path); c.row_factory=sqlite3.Row; c.execute('PRAGMA foreign_keys=ON'); return c
    with connect() as c:
        cols={r[1] for r in c.execute('PRAGMA table_info(Booking)')}
        for name in ['Actual_Return_Date','Return_Condition','Inspection_Remarks','Rejection_Reason']:
            if name not in cols: c.execute(f'ALTER TABLE Booking ADD COLUMN {name} TEXT')
        c.execute('CREATE TABLE IF NOT EXISTS Admin_Activity (Activity_ID INTEGER PRIMARY KEY, Action TEXT NOT NULL, Booking_ID INTEGER, Details TEXT, Created_At TEXT DEFAULT CURRENT_TIMESTAMP)')
    oldget=handler.do_GET; oldpost=handler.do_POST; oldcreate=handler._api_create_booking; oldlist=handler._api_get_bookings
    def fail(self,msg): return self._send_json({'success':False,'message':msg},400)
    def log(c,action,bid,details=''):
        c.execute('INSERT INTO Admin_Activity(Action,Booking_ID,Details) VALUES(?,?,?)',(action,bid,details))
    def eligibility(c,uid,typ):
        if c.execute("SELECT 1 FROM Booking WHERE Student_ID=? AND Borrower_Type=? AND Booking_Status='Approved' AND Return_Date<?",(uid,typ,str(date.today()))).fetchone(): return 'Borrower has overdue loans.'
        if c.execute("SELECT COUNT(*) FROM Booking WHERE Student_ID=? AND Borrower_Type=? AND Booking_Status='Approved'",(uid,typ)).fetchone()[0]>=3: return 'Maximum of three active loans reached.'
    def create(self,b):
        with connect() as c:
            reason=eligibility(c,b.get('student_id'),b.get('borrower_type','Student'))
            if reason: return fail(self,reason)
            if c.execute("SELECT 1 FROM Booking WHERE Student_ID=? AND Borrower_Type=? AND Resource_ID=? AND Booking_Status IN ('Pending','Approved')",(b.get('student_id'),b.get('borrower_type','Student'),b.get('resource_id'))).fetchone(): return fail(self,'An active request already exists.')
        return oldcreate(self,b)
    def status(self,b):
        bid=b.get('booking_id'); target=b.get('status'); reason=str(b.get('reason') or '').strip()
        with connect() as c:
            c.execute('BEGIN IMMEDIATE')
            r=c.execute('SELECT B.*,R.Availability_Status FROM Booking B JOIN Resource R USING(Resource_ID) WHERE Booking_ID=?',(bid,)).fetchone()
            if not r: return fail(self,'Booking not found.')
            if target in ('Approved','Rejected') and r['Booking_Status']!='Pending' or target=='Returned' and r['Booking_Status']!='Approved': return fail(self,'Invalid booking transition.')
            if target=='Approved':
                error=eligibility(c,r['Student_ID'],r['Borrower_Type'])
                if error: return fail(self,error)
                if r['Availability_Status']!='Available' or c.execute("SELECT 1 FROM Booking WHERE Resource_ID=? AND Booking_Status='Approved'",(r['Resource_ID'],)).fetchone(): return fail(self,'Resource is not available.')
                c.execute("UPDATE Resource SET Availability_Status='Booked' WHERE Resource_ID=?",(r['Resource_ID'],))
            elif target=='Rejected':
                if not reason or len(reason)>500: return fail(self,'Provide a rejection reason (1–500 characters).')
                c.execute('UPDATE Booking SET Rejection_Reason=? WHERE Booking_ID=?',(reason,bid))
            elif target=='Returned':
                c.execute("UPDATE Booking SET Actual_Return_Date=?,Return_Condition='Awaiting inspection' WHERE Booking_ID=?",(str(date.today()),bid))
                c.execute("UPDATE Resource SET Availability_Status='Maintenance' WHERE Resource_ID=? AND NOT EXISTS (SELECT 1 FROM Booking WHERE Resource_ID=? AND Booking_Status='Approved' AND Booking_ID!=?)",(r['Resource_ID'],r['Resource_ID'],bid))
            else: return fail(self,'Invalid status.')
            c.execute('UPDATE Booking SET Booking_Status=? WHERE Booking_ID=?',(target,bid)); log(c,target,bid,reason)
        return self._send_json({'success':True,'message':'Booking updated.'})
    def get(self):
        from urllib.parse import urlparse,parse_qs
        p=urlparse(self.path); q=parse_qs(p.query)
        if p.path not in ('/api/final/history','/api/final/activity'): return oldget(self)
        with connect() as c:
            if p.path.endswith('activity'): rows=c.execute('SELECT * FROM Admin_Activity ORDER BY Activity_ID DESC LIMIT 200').fetchall()
            else:
                sql='SELECT B.*, R.Resource_Name FROM Booking B JOIN Resource R USING(Resource_ID)'; args=[]
                if q.get('student_id'): sql+=' WHERE Student_ID=? AND Borrower_Type=?'; args=[q['student_id'][0],q.get('borrower_type',['Student'])[0]]
                rows=c.execute(sql+' ORDER BY Booking_ID DESC',args).fetchall()
        return self._send_json({'success':True,'records':[dict(r) for r in rows]})
    def post(self):
        if self.path.split('?')[0]!='/api/final/inspect': return oldpost(self)
        b=self._read_body_json(); condition=b.get('condition'); bid=b.get('booking_id'); remarks=str(b.get('remarks') or '')[:500]
        if condition not in ('Good','Minor damage','Major damage','Missing components'): return fail(self,'Invalid condition.')
        with connect() as c:
            c.execute('BEGIN IMMEDIATE'); r=c.execute("SELECT * FROM Booking WHERE Booking_ID=? AND Booking_Status='Returned' AND Return_Condition='Awaiting inspection'",(bid,)).fetchone()
            if not r: return fail(self,'No pending inspection.')
            c.execute('UPDATE Booking SET Return_Condition=?,Inspection_Remarks=? WHERE Booking_ID=?',(condition,remarks,bid))
            c.execute("UPDATE Resource SET Availability_Status=? WHERE Resource_ID=? AND NOT EXISTS (SELECT 1 FROM Booking WHERE Resource_ID=? AND Booking_Status='Approved')",('Available' if condition=='Good' else 'Maintenance',r['Resource_ID'],r['Resource_ID']))
            log(c,'Inspection',bid,condition+': '+remarks)
        return self._send_json({'success':True})
    handler.do_GET=get; handler.do_POST=post; handler._api_create_booking=create; handler._api_update_booking_status=status
