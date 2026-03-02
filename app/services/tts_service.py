import os
import subprocess
from flask import current_app

def init_engine():
    # No-op for direct espeak call
    pass

def get_audio_path(text):
    """
    Returns the web-accessible path for the audio file.
    Does NOT generate the file.
    """
    filename = f"{text}.mp3"
    return f"/static/audio/{filename}"

def generate_audio_file(text, filename=None):
    """
    Generates an audio file for the given text using 'edge-tts' command directly.
    If filename is not provided, uses the text as the filename.
    """
    if not text:
        return None
        
    text = text.strip()
    if not filename:
        filename = f"{text}.mp3"
    
    # Path inside the container/local filesystem
    abs_dir = os.path.join(current_app.root_path, 'static', 'audio')
    abs_path = os.path.join(abs_dir, filename)
    
    # Web path
    web_path = f"/static/audio/{filename}"
    
    # If exists, we skip generation (assuming text->file mapping is stable)
    if os.path.exists(abs_path):
        return web_path
        
    try:
        # Ensure audio dir exists
        os.makedirs(abs_dir, exist_ok=True)
        
        # Use edge-tts directly
        # Voice: zh-TW-HsiaoChenNeural (Natural Taiwanese Mandarin)
        # --write-media: Writes to file
        
        cmd = [
            'edge-tts', 
            '--voice', 'zh-TW-HsiaoChenNeural', 
            '--text', text, 
            '--write-media', abs_path
        ]
        
        subprocess.run(cmd, check=True)
            
    except Exception as e:
        print(f"TTS Error ({text}): {e}")
        return None
        
    return web_path

def warmup_tts():
    """
    Generates the shared 'Not Present' audio file and potentially others.
    """
    print("Initializing TTS Warmup...")
    generate_audio_file("沒到", "沒到.mp3")
    generate_audio_file("全員到齊", "全員到齊.mp3")
    generate_audio_file("上述為本次缺席人員", "上述為本次缺席人員.mp3")
    print("TTS Warmup Complete: System audio generated.")

