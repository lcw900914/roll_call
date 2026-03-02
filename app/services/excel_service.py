import openpyxl
from app import db
from app.models import Class, Student, User

def parse_excel_and_import(filepath, serial_number=None):
    """
    Parses an uploaded Excel file.
    Required Columns: "姓名", "學號"
    Optional Column: "班級" (if missing, uses filename or prompt-assigned name)
    """
    try:
        workbook = openpyxl.load_workbook(filepath, data_only=True)
        sheet = workbook.active
        
        # Read header (row 1)
        headers = [str(cell.value).strip() if cell.value else "" for cell in sheet[1]]
        
        try:
            idx_name = headers.index("姓名")
            idx_no = headers.index("學號")
        except ValueError:
            return False, "內容格式不符(須包含學號姓名)"
            
        idx_class = headers.index("班級") if "班級" in headers else -1
        
        current_class = None
        current_class_name = ""
        
        # Iterate rows (skip header)
        for row in sheet.iter_rows(min_row=2, values_only=True):
            if not row or all(cell is None for cell in row):
                continue
                
            student_name = str(row[idx_name]).strip() if row[idx_name] else None
            student_no = str(row[idx_no]).strip() if row[idx_no] else None
            
            if not student_name or not student_no:
                continue
                
            # Determine class name
            class_name_in = "未命名班級"
            if idx_class != -1 and row[idx_class]:
                class_name_in = str(row[idx_class]).strip()
            
            # Check/Create Class
            if class_name_in != current_class_name:
                current_class_name = class_name_in
                current_class = Class.query.filter_by(name=class_name_in).first()
                if not current_class:
                    current_class = Class(name=class_name_in, serial_number=serial_number)
                    db.session.add(current_class)
                    db.session.flush()
            
            # Create Student
            student = Student(
                class_id=current_class.id,
                student_number=student_no,
                name=student_name
            )
            db.session.add(student)
            db.session.flush()
            
            # Create User Account automatically
            # Logic: Serial(2 digits) + student_no
            s_prefix = serial_number.zfill(2) if serial_number else "00"
            acc_id = f"{s_prefix}{student_no}"
            
            if not User.query.filter_by(username=acc_id).first():
                user = User(
                    username=acc_id,
                    role='STUDENT',
                    student_link_id=student.id
                )
                user.set_password(acc_id)
                db.session.add(user)
            
        db.session.commit()
        return True, "匯入成功並已自動建立學生帳號"
    except Exception as e:
        db.session.rollback()
        return False, f"發生錯誤: {str(e)}"
