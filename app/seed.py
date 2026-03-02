import random
from app import db
from app.models import User, Class, Student

def seed_database():
    """Initializes the database with default data if empty."""
    
    # Check if data exists
    if User.query.first():
        return

    print("Seeding database...")
    
    # 1. Create Teacher
    teacher = User(username='lcw', role='TEACHER')
    teacher.set_password('00000000')
    db.session.add(teacher)
    
    # 2. Create Classes
    classes_info = [
        {'name': '一班 (Class 1)', 'code': 1},
        {'name': '二班 (Class 2)', 'code': 2},
        {'name': '三班 (Class 3)', 'code': 3}
    ]
    
    created_classes = []
    for c_info in classes_info:
        cls = Class(name=c_info['name'])
        db.session.add(cls)
        created_classes.append((cls, c_info['code']))
        
    db.session.commit()
    
    # 3. Create Students & Accounts
    surnames = ['趙', '錢', '孫', '李', '周', '吳', '鄭', '王', '馮', '陳', '褚', '衛', '蔣', '沈', '韓', '楊']
    names_2 = ['家', '豪', '志', '明', '俊', '傑', '欣', '怡', '雅', '婷', '宗', '翰']
    names_3 = ['宇', '安', '平', '凡', '凱', '文', '琪', '君', '弘', '瑋']
    
    def generate_name():
        return random.choice(surnames) + random.choice(names_2) + random.choice(names_3)

    for cls_obj, code in created_classes:
        # Generate 10 students
        names = sorted([generate_name() for _ in range(10)]) # Sort by name ~ stroke count proxy
        
        for idx, name in enumerate(names):
            student_num = idx + 1
            # Account format: Code(2digits) + StudNum(2digits) e.g. 0101
            username = f"{code:02d}{student_num:02d}"
            
            student = Student(
                class_id=cls_obj.id,
                student_number=student_num,
                name=name,
                stroke_count=0 
            )
            db.session.add(student)
            db.session.flush() # Get ID
            
            # Create User Account for STUDENT
            user = User(
                username=username,
                role='STUDENT',
                student_link_id=student.id
            )
            user.set_password(username) # Default password = username
            db.session.add(user)
            
    db.session.commit()
    print("New Database seeded with Student Accounts!")
