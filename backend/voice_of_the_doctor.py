import os
import asyncio
import edge_tts
from gtts import gTTS
import elevenlabs
from elevenlabs.client import ElevenLabs
from dotenv import load_dotenv

load_dotenv()

async def _generate_edge_tts(text, voice, output_file):
    communicate = edge_tts.Communicate(text, voice)
    await communicate.save(output_file)

def text_to_speech_with_edge(input_text, output_filepath):
    """Generates high-quality audio using Microsoft Edge TTS and returns its filepath."""
    voice = "en-US-AriaNeural"  # Warm, clear female neural voice, perfect for empathy
    try:
        asyncio.run(_generate_edge_tts(input_text, voice, output_filepath))
        return output_filepath
    except Exception as e:
        print(f"Edge TTS failed with error: {e}. Falling back to gTTS.")
        return text_to_speech_with_gtts(input_text, output_filepath)

def text_to_speech_with_gtts(input_text, output_filepath):
    """Generates audio using Google TTS and returns its filepath."""
    lang = 'en'
    audioobj = gTTS(
        text=input_text,
        lang=lang,
        slow=False
    )
    audioobj.save(output_filepath)
    return output_filepath

def text_to_speech_with_elevenlabs(input_text, output_filepath):
    """Generates audio using ElevenLabs API and returns its filepath. Falls back to Edge TTS."""
    api_key = os.environ.get("ELEVENLABS_API_KEY")
    # If the user does not have an ElevenLabs API key, fallback to edge-tts seamlessly.
    if not api_key or api_key.strip() == "":
        print("ELEVENLABS_API_KEY not found. Falling back to high-quality Edge TTS.")
        return text_to_speech_with_edge(input_text, output_filepath)

    try:
        client = ElevenLabs(api_key=api_key)
        audio = client.generate(
            text=input_text,
            voice="Emma", # Warm, empathetic American female voice
            output_format="mp3_22050_32kbps",
            model="eleven_turbo_v3"
        )
        elevenlabs.save(audio, output_filepath)
        return output_filepath
    except Exception as e:
        print(f"ElevenLabs failed with error: {e}. Falling back to Edge TTS.")
        return text_to_speech_with_edge(input_text, output_filepath)
