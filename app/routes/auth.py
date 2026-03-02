from flask import Blueprint, request, jsonify
from flask_login import login_user, logout_user, login_required, current_user
from ..models import User
from .. import db

bp = Blueprint('auth', __name__, url_prefix='/auth')

@bp.route('/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    
    user = User.query.filter_by(username=username).first()
    
    if user is None or not user.check_password(password):
        return jsonify({'success': False, 'message': '帳號或密碼錯誤 (Invalid username or password)'}), 401
    
    login_user(user)
    
    role_display = '學生 (Student)'
    real_name = user.username
    if user.role == 'TEACHER':
        role_display = '老師 (Teacher)'
    elif user.role == 'TA':
        role_display = '助教 (Teaching Assistant)'
    
    if user.student_identity:
        real_name = user.student_identity.name
        
    return jsonify({
        'success': True,
        'user': {
            'username': user.username,
            'real_name': real_name,
            'role': user.role,
            'role_display': role_display,
            'must_change_password': (user.role == 'STUDENT' and not user.default_password_changed)
        }
    })

@bp.route('/change_password', methods=['POST'])
@login_required
def change_password():
    data = request.json
    new_password = data.get('new_password')
    
    if not new_password or len(new_password) < 4:
        return jsonify({'success': False, 'message': '密碼太短 (Too short)'})
        
    current_user.set_password(new_password)
    current_user.default_password_changed = True
    db.session.add(current_user) # Explicit add for clarity
    db.session.commit()
    
    return jsonify({'success': True, 'message': '密碼已變更 (Password Changed)'})

@bp.route('/reset_password', methods=['POST'])
@login_required
def reset_password():
    if current_user.role != 'TEACHER':
        return jsonify({'success': False, 'message': 'Unauthorized'}), 403
        
    data = request.json
    student_id = data.get('student_id')
    
    # User is linked to student
    target_user = User.query.filter_by(student_link_id=student_id).first()
    if not target_user:
         # Try to find by username if student ID logic fails, or create one?
         # For now assume seeded users exist.
         return jsonify({'success': False, 'message': 'User not found'})
         
    # Reset to username
    target_user.set_password(target_user.username)
    target_user.default_password_changed = False
    db.session.commit()
    
    return jsonify({'success': True, 'message': f'已重置該學生密碼為: {target_user.username}'})

@bp.route('/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    return jsonify({'success': True, 'message': '已登出 (Logged out)'})

@bp.route('/status', methods=['GET'])
def status():
    if current_user.is_authenticated:
        role_display = '學生 (Student)'
        real_name = current_user.username
        if current_user.role == 'TEACHER':
            role_display = '老師 (Teacher)'
        elif current_user.role == 'TA':
            role_display = '助教 (Teaching Assistant)'
            
        if current_user.student_identity:
            real_name = current_user.student_identity.name

        return jsonify({
            'authenticated': True,
            'user': {
                'username': current_user.username,
                'real_name': real_name,
                'role': current_user.role,
                'role_display': role_display,
                'must_change_password': (current_user.role == 'STUDENT' and not current_user.default_password_changed)
            }
        })
    return jsonify({'authenticated': False})
