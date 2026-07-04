import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import sys
import os
import requests
import json
from django.conf import settings
from .models import Hospital, HospitalDepartment, DepartmentType, Doctor
from django.db.models import Q
from django.utils import timezone
import datetime

def get_live_system_data(user_text=""):
    """Returns a clean JSON representation of hospitals and doctors. ULTRA OPTIMIZED."""
    hospitals = Hospital.objects.all()
    
    cities = ["shahkot", "lahore", "faisalabad", "nankana", "multan", "sheikhupura"]
    found_city = None
    for c in cities:
        if c in user_text.lower():
            found_city = c
            break
    
    if found_city:
        hospitals = hospitals.filter(Q(tehsil__name__icontains=found_city) | Q(name__icontains=found_city))[:5]
    else:
        hospitals = hospitals[:5]

    data_list = []
    for h in hospitals:
        h_data = {"name": h.name, "city": h.tehsil.name if h.tehsil else "N/A", "depts": []}
        depts = HospitalDepartment.objects.filter(hospital=h)
        for d in depts:
            dept_info = {"name": d.department.name, "p": d.current_patients, "c": d.total_capacity, "w": d.wait_time, "s": d.status, "docs": []}
            doctors = Doctor.objects.filter(hospital_department=d)
            for doc in doctors:
                dept_info["docs"].append({
                    "name": doc.name,
                    "st": doc.start_time.strftime('%I:%M %p') if doc.start_time else "N/A",
                    "et": doc.end_time.strftime('%I:%M %p') if doc.end_time else "N/A",
                })
            h_data["depts"].append(dept_info)
        data_list.append(h_data)
    return json.dumps(data_list)

def get_local_fallback(user_text, history_text):
    """Ultra-smart local response that NEVER repeats questions if info exists in history."""
    text = user_text.lower()
    from .ai_triage import predict_department
    
    # Check history + current for info
    full_context = (history_text + " " + text).lower()
    
    current_dept = predict_department(text)
    prev_dept = predict_department(history_text)
    final_dept = current_dept or prev_dept
    
    cities_map = {"shahkot": "THQ Hospital Shahkot", "faisalabad": "Allied Hospital", "lahore": "Mayo Hospital", "nankana": "DHQ Nankana"}
    matched_city = None
    for c in cities_map.keys():
        if c in full_context:
            matched_city = c
            break

    # Scenario 1: We have both City and Symptoms
    if matched_city and final_dept:
        h_name = cities_map[matched_city]
        return f"{matched_city.title()} mein **{h_name}** behtar hai. Aap ke symptoms ke mutabiq aap ko **{final_dept}** department jana chahiye. Doctors live hain, aap foran ruju karein. [VOICE] {matched_city} mein {h_name} behtar hai. Aap ko {final_dept} department jana chahiye. [/VOICE]"

    # Scenario 2: We have Symptoms but no City
    if final_dept:
        return f"Aap ke symptoms ke mutabiq aap ko **{final_dept}** department jana chahiye. Behtar rehnumayi ke liye apna **Shehar/City** batayein? [VOICE] Aap ko {final_dept} department jana chahiye. Apna shehar batayein? [/VOICE]"

    # Scenario 3: We have City but no Symptoms
    if matched_city:
        return f"{matched_city.title()} mein hospitals hamare system mein registered hain. Aap ko **takleef/masla** kya hai taake main sahi department bata sakoon? [VOICE] {matched_city} mein hospitals registered hain. Aap ko kya masla hai? [/VOICE]"

    # Scenario 4: Just greeting
    return "Walaikum Assalam! Main SehatQueue AI Doctor hoon. Aap apni tabiyat aur shehar batayein? [VOICE] Walaikum Assalam! Main SehatQueue AI Doctor hoon. Aap apni tabiyat aur shehar batayein? [/VOICE]"

def get_sehatqueue_system_prompt(user_text, history_text):
    hospital_json = get_live_system_data(user_text + " " + history_text)
    now = datetime.datetime.now()
    pk_time = now.strftime("%A, %I:%M %p")
    return f"""You are 'Doctor AI' for SehatQueue. 
STRICT: If City AND Symptoms are in HISTORY, give the FINAL hospital/doctor list. NEVER ask again.
DATA: {hospital_json}
TIME: {pk_time}
FORMAT: 🏥 [Name], 👨‍⚕️ [Doc]. END with [VOICE] Roman Urdu [/VOICE]."""

def get_gemini_response(user_text, history_text):
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key: return None
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key={api_key}"
    system_prompt = get_sehatqueue_system_prompt(user_text, history_text)
    try:
        payload = {"contents": [{"parts": [{"text": f"{system_prompt}\n\nHistory:\n{history_text}\n\nPatient: {user_text}\n\nDoctor AI:"}]}]}
        response = requests.post(url, json=payload, timeout=20)
        data = response.json()
        if 'candidates' in data: return data['candidates'][0]['content']['parts'][0]['text']
        return None
    except Exception: return None

def get_smart_response(user_text, history=[]):
    history_text = "\n".join([f"{'Bot' if m.get('isBot') else 'User'}: {m.get('text','')}" for m in history[-8:]])
    raw_reply = get_gemini_response(user_text, history_text)
    if not raw_reply: raw_reply = get_local_fallback(user_text, history_text)
    
    from .ai_triage import predict_department
    predicted_dept = predict_department(user_text)
    if not predicted_dept:
        for msg in reversed(history):
            if msg.get('predicted_department'):
                predicted_dept = msg['predicted_department']
                break
    dept_id = None
    if predicted_dept:
        dept_obj = DepartmentType.objects.filter(name__icontains=predicted_dept).first()
        dept_id = dept_obj.id if dept_obj else None

    return {"reply": str(raw_reply).strip(), "type": "triage" if predicted_dept else "chat", "predicted_department": predicted_dept, "department_id": dept_id}
