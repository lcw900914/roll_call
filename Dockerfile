FROM python:3.9-slim

# Install system dependencies for pyttsx3 (espeak) and general tools
RUN apt-get update && apt-get install -y \
    espeak \
    ffmpeg \
    libespeak1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Create directory for database and generated audio
RUN mkdir -p instance app/static/audio

EXPOSE 5000

CMD ["python", "run.py"]
