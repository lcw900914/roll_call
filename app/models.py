from datetime import datetime
from flask_login import UserMixin
from werkzeug.security import generate_password_hash, check_password_hash
from . import db

class User(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(64), unique=True, nullable=False)
    password_hash = db.Column(db.String(128))
    role = db.Column(db.String(20), nullable=False, default='STUDENT') # TEACHER, TA, STUDENT
    student_link_id = db.Column(db.Integer, db.ForeignKey('student.id'), nullable=True) # If user is a student/TA
    default_password_changed = db.Column(db.Boolean, default=False)
    
    def set_password(self, password):
        self.password_hash = generate_password_hash(password)
        
    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

class Class(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(64), unique=True, nullable=False)
    serial_number = db.Column(db.String(10), nullable=True) # e.g. "01", "02"
    students = db.relationship('Student', backref='student_class', lazy='dynamic')
    sessions = db.relationship('AttendanceSession', backref='session_class', lazy='dynamic')

class Student(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    class_id = db.Column(db.Integer, db.ForeignKey('class.id'), nullable=False)
    student_number = db.Column(db.Integer, nullable=False) # 1-10 based on stroke count
    name = db.Column(db.String(64), nullable=False)
    stroke_count = db.Column(db.Integer, default=0) # For sorting
    
    # Identify if this student has a user account (is TA?)
    user_account = db.relationship('User', uselist=False, backref='student_identity')

class AttendanceSession(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    class_id = db.Column(db.Integer, db.ForeignKey('class.id'), nullable=False)
    date = db.Column(db.DateTime, default=datetime.utcnow)
    is_finalized = db.Column(db.Boolean, default=False)
    records = db.relationship('AttendanceRecord', backref='session', lazy='dynamic')

class AttendanceRecord(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey('attendance_session.id'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('student.id'), nullable=False)
    status = db.Column(db.String(20), default='PRESENT') # PRESENT, ABSENT, LATE, EXCUSED
    notes = db.Column(db.String(200))
    student = db.relationship('Student')

    # For TA modifications
    modification_requests = db.relationship('ModificationRequest', backref='record', lazy='dynamic')

class ModificationRequest(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(db.Integer, db.ForeignKey('attendance_record.id'), nullable=False)
    requested_by_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    new_status = db.Column(db.String(20), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    approved = db.Column(db.Boolean, default=False) # False=Pending, True=Approved (Rejected records can be deleted or marked differently)
