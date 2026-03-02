from app import create_app
from app.seed import seed_database

app = create_app()

if __name__ == '__main__':
    with app.app_context():
        seed_database()
    # Listen on all interfaces for Docker
    app.run(host='0.0.0.0', port=5000, debug=True)
