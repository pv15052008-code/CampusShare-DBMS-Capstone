from pathlib import Path
import shutil, sqlite3, datetime
root=Path.cwd(); source=Path(__file__).resolve().parent
app=root/'app.py'; db=root/'database/campus_share.db'
if not app.exists() or not db.exists(): raise SystemExit('Run from CampusShare with existing SQLite database.')
backup=root/('upgrade_backup_'+datetime.datetime.now().strftime('%Y%m%d_%H%M%S')); backup.mkdir()
with sqlite3.connect(db) as a, sqlite3.connect(backup/'campus_share.db') as b: a.backup(b)
for f in ['app.py','static/js/api.js','static/js/admin.js','static/js/dashboard.js']:
    p=root/f; shutil.copy2(p,backup/p.name)
    if f=='app.py':
        s=p.read_text(encoding='utf-8-sig'); marker='    init_database()\n'; assert marker in s
        if 'final_upgrade import install' not in s: p.write_text(s.replace(marker,marker+'    if DB_ENGINE == "sqlite":\n        from final_upgrade import install\n        install(CampusShareHandler, DB_PATH)\n',1),encoding='utf-8')
    else:
        extra=(source/'static/js'/p.name).read_text(); s=p.read_text(encoding='utf-8-sig')
        if '// FINAL CAMPUS UPGRADE' not in s: p.write_text(s+'\n'+extra,encoding='utf-8')
shutil.copy2(source/'final_upgrade.py',root/'final_upgrade.py'); print('Installed. Backup:',backup)
