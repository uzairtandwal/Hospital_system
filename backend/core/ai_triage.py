# Keyword-Based AI Triage Fallback with Urdu Script and Roman Urdu Support
# Supports all registered department types in SehatQueue database.

RULES = {
    "Emergency": ["accident", "khoon", "blood", "cut", "kat", "chot", "injury", "hath", "emergency", "zakhmi", "serious", "bleed", "حادثہ", "خون", "چوٹ", "زخمی", "ایمرجنسی", "شدید", "زخم"],
    "OPD": ["bukhar", "fever", "cough", "nazla", "zukaam", "headache", "sir", "thakawat", "khansi", "checkup", "general", "بخار", "کھانسی", "نزلہ", "زکام", "سر درد", "تھکاوٹ", "چیک اپ"],
    "Operation Theatre": ["operation", "surgery", "op", "operet", "سرجری", "آپریشن"],
    "ICU": ["icu", "critical", "ventilator", "ventelator", "آئی سی یو", "وینٹی لیٹر"],
    "Cardiology": ["dil", "heart", "chest", "dharkan", "attack", "saans", "bp", "blood pressure", "angina", "دل", "سینے", "بلڈ پریشر", "دھڑکن", "ہارٹ"],
    "Neurology": ["dimagh", "brain", "fit", "stroke", "paralysis", "falij", "mirgi", "dora", "دماغ", "فالج", "جھٹکے", "سٹروک"],
    "Orthopedic": ["haddi", "bone", "fracture", "joint", "kamar", "knee", "godi", "tang", "jor", "tooti", "hadi", "taang", "ہڈی", "فریکچر", "درد", "جوڑ", "ٹانگ", "کمر", "گھٹنا", "ٹوٹی"],
    "Eye": ["aankh", "eye", "nazar", "vision", "blind", "lens", "redness", "آنکھ", "نظر", "بینائی", "آنکھیں"],
    "Maternity": ["pregnant", "pregnancy", "hamal", "women", "aurat", "delivery", "bacha paida", "gyne", "gynae", "حمل", "حاملہ", "زچگی", "عورت", "ڈیلیوری"],
    "Dental": ["daant", "teeth", "tooth", "moun", "mouth", "gum", "مسوڑھے", "دانت", "منہ"],
    "Pediatric": ["bacha", "child", "kid", "baby", "rota", "children", "milad", "infant", "بچہ", "بچوں", "بچی", "شیر خوار"],
    "Pulmonology": ["asthma", "saans", "cough", "lung", "phayphray", "respiratory", "breath", "دما", "پھیپھڑے", "سانس"],
    "Hematology": ["blood disease", "anemia", "thalessemia", "khoon ki kami", "blood cell", "ہیموگلوبن", "خون کی کمی", "تھیلیسیمیا"],
    "Dialysis": ["dialysis", "kidney wash", "gurda safai", "ڈائلیسس", "گردہ واش"],
    "Pathology": ["biopsy", "specimen", "tissue", "report", "پیتھالوجی", "ٹیسٹ"],
    "Radiology": ["xray", "x-ray", "ultrasound", "ct scan", "mri", "ایکسرے", "الٹراساؤنڈ"],
    "Laboratory": ["blood test", "urine test", "lab", "test", "microscope", "لیب", "ٹیسٹ"],
    "Cardiac ICU": ["ccu", "cardiac icu", "heart critical", "کارڈیک"],
    "Neonatal ICU": ["nicu", "newborn icu", "infant icu", "نوزائیدہ"],
    "Pharmacy": ["dawa", "medicine", "syrup", "tablet", "medical store", "pharmacy", "dawai", "دوا", "دوائی", "فارمیسی"],
    "Physiotherapy": ["exercise", "physio", "therapy", "muscle", "physiotherapy", "ورزش", "فزیوتھراپی"],
    "Oncology": ["cancer", "tumor", "chemo", "rasoli", "oncology", "کینسر", "رسولی", "ٹیومر"],
    "Dermatology": ["skin", "jild", "kharish", "itch", "daane", "red", "spots", "rash", "pimples", "جلد", "خارش", "دانے", "رائیش"],
    "ENT": ["kan", "ear", "nose", "throat", "gala", "naak", "tonsil", "gullay", "کان", "ناک", "گلا", "ٹانسر"],
    "Psychiatry": ["depression", "anxiety", "tension", "zehni", "dost", "mood", "psychiatry", "ذہنی", "ٹینشن", "ڈپریشن", "نفسیات"],
    "Burns Unit": ["burn", "jal", "aag", "acid", "jalsa", "pyro", "جل گیا", "آگ", "تھزاب"],
    "Vascular Surgery": ["vein", "artery", "vascular", "blood vessel", "رگیں", "رگ"],
    "Nephrology": ["kidney", "gurda", "nephro", "kidney pain", "گردے", "گردہ"],
    "Gastroenterology": ["pet", "stomach", "pait", "gastric", "vomit", "ultee", "haiza", "pain pet", "digest", "liver", "jigar", "loose motion", "پیٹ", "معدہ", "الٹی", "جگر", "پیٹ درد"],
    "Urology": ["pishab", "urine", "kidney stone", "bladder", "urology", "پیشاب", "مثانہ"]
}

def predict_department(symptoms):
    symptoms = symptoms.lower().strip()
    
    scores = {dept: 0 for dept in RULES.keys()}
    
    for dept, keywords in RULES.items():
        for kw in keywords:
            if kw in symptoms:
                # Add higher weight for key symptom matches
                if dept == "Gastroenterology" and (kw == "pet" or kw == "pait" or kw == "پیٹ"):
                    scores[dept] += 5
                elif dept == "Cardiology" and (kw == "dil" or kw == "heart" or kw == "دل"):
                    scores[dept] += 5
                elif dept == "Orthopedic" and (kw == "tang" or kw == "taang" or kw == "ٹانگ" or kw == "tooti" or kw == "ٹوٹی"):
                    scores[dept] += 5
                else:
                    scores[dept] += 2
                    
    if not any(scores.values()):
        return None
        
    best_dept = max(scores, key=scores.get)
    return best_dept

if __name__ == "__main__":
    print(predict_department("mujhe dil mein thora dard hai"))
    print(predict_department("میرے پیٹ میں درد ہے"))
