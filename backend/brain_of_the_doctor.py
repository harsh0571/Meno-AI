import os
import base64
from groq import Groq
from dotenv import load_dotenv

load_dotenv()

def encode_image(image_path):
    with open(image_path, "rb") as image_file:
        return base64.b64encode(image_file.read()).decode('utf-8')

def analyze_image_with_query(query, encoded_image=None, model="meta-llama/llama-4-scout-17b-16e-instruct", chat_history=None):
    client = Groq()
    
    # Base message content with just text
    message_content = [
        {
            "type": "text",
            "text": query
        }
    ]
    
    # If an image was provided, append it to the message content
    if encoded_image:
        message_content.append(
            {
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/jpeg;base64,{encoded_image}",
                }
            }
        )

    # Prepare messages payload
    if chat_history is None:
        messages = [
            {
                "role": "user",
                "content": message_content
            }
        ]
    else:
        messages = list(chat_history)
        messages.append({
            "role": "user",
            "content": message_content
        })

    chat_completion = client.chat.completions.create(
        model=model,
        messages=messages
    )
    
    response = chat_completion.choices[0].message.content
    
    # Update chat history in place if provided
    if chat_history is not None:
        chat_history.append({
            "role": "user",
            "content": message_content
        })
        chat_history.append({
            "role": "assistant",
            "content": response
        })
        
    return response
