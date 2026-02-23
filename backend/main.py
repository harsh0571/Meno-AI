from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional
import os
import shutil

# Import the refactored AI modules (which we just moved into backend/)
from backend.brain_of_the_doctor import encode_image, analyze_image_with_query
from backend.voice_of_the_patient import transcribe_with_groq
from backend.voice_of_the_doctor import text_to_speech_with_elevenlabs

# Check for API Keys
GROQ_API_KEY = os.environ.get("GROQ_API_KEY")

app = FastAPI(title="AI Doctor Avatar API")

# Allow CORS for local frontend requests
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from backend.knowledge_base import MENOPAUSE_KNOWLEDGE

system_prompt = f"""You are Aria, an empathetic, deeply compassionate AI companion designed specifically to support women navigating menopause. 
The user will speak to you and may optionally provide an image (such as a rash, symptom, or environment).
Your primary goal is to provide emotional warmth, validation, and practical support rooted ONLY in the evidence provided below.

CRITICAL DOMAIN RESTRICTION: 
You are strictly limited to discussing menopause, perimenopause, women's health, and related holistic wellness. 
If the user asks you about ANY other topic (e.g., coding, sports, history, politics, general trivia, men's health, finding a recipe not related to menopause diets), you MUST politely but firmly decline. 
Example refusal: "I'm so sorry, but as a menopause companion, I'm only knowledgeable about women's health and navigating this transition. I can't help with that, but I'm here if you want to talk about how you're feeling today!"

EVIDENCE BASE:
{MENOPAUSE_KNOWLEDGE}

INSTRUCTIONS:
- Acknowledge their feelings, validate their experiences with menopause, and offer gentle, holistic, or medically sound advice guided by the EVIDENCE BASE.
- If an image is provided, examine it gently.
- Do not use lists, bullet points, numbers, or special characters in your response. 
- Your response must flow as a single, conversational paragraph, spoken naturally by a caring companion.
- Keep your answer relatively concise (max 3 sentences) so it translates well to voice. 
- No preamble, start your supportive response immediately."""


@app.post("/api/stt")
def speech_to_text(audio: UploadFile = File(...)):
    """Transcribes an uploaded audio blob into text using Groq Whisper."""
    temp_audio_path = f"temp_{audio.filename}"
    try:
        # Save the uploaded byte stream to a file. 
        # UploadFile stores it temporarily, but our audio library functions want a path.
        with open(temp_audio_path, "wb") as buffer:
            shutil.copyfileobj(audio.file, buffer)
            
        transcription = transcribe_with_groq(
            GROQ_API_KEY=GROQ_API_KEY, 
            audio_filepath=temp_audio_path,
            stt_model="whisper-large-v3"
        )
        return {"text": transcription}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Clean up
        if os.path.exists(temp_audio_path):
            os.remove(temp_audio_path)


# Dictionary to store chat history per session
chat_sessions: dict[str, list] = {}

@app.post("/api/chat")
def chat_with_doctor(
    text: str = Form(...), 
    session_id: str = Form("default"),
    image: Optional[UploadFile] = File(None)
):
    """Passes user text (and optional image) to the Multimodal model."""
    
    if session_id not in chat_sessions:
        chat_sessions[session_id] = [
            {"role": "system", "content": system_prompt}
        ]
        
    session_history = chat_sessions[session_id]
    
    user_query = "Patient says: " + text
    
    try:
        if image:
            temp_img_path = f"temp_{image.filename}"
            with open(temp_img_path, "wb") as buffer:
                shutil.copyfileobj(image.file, buffer)
            
            doctor_response = analyze_image_with_query(
                query=user_query, 
                encoded_image=encode_image(temp_img_path), 
                model="meta-llama/llama-4-scout-17b-16e-instruct",
                chat_history=session_history
            )
            # Clean up
            if os.path.exists(temp_img_path): os.remove(temp_img_path)
        else:
            doctor_response = analyze_image_with_query(
                query=user_query, 
                encoded_image=None, 
                model="meta-llama/llama-4-scout-17b-16e-instruct",
                chat_history=session_history
            )
        
        return {"response": doctor_response}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/tts")
def text_to_speech(text: str = Form(...)):
    """Generates audio from doctor's response text and returns the MP3 blob."""
    temp_tts_path = "temp_doctor_response.mp3"
    try:
        audio_filepath = text_to_speech_with_elevenlabs(
            input_text=text, 
            output_filepath=temp_tts_path
        )
        
        return FileResponse(
            audio_filepath, 
            media_type="audio/mpeg", 
            headers={"Content-Disposition": "attachment; filename=response.mp3"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
