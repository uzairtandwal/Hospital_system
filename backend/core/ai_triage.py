# Keyword-Based AI Triage with Urdu Script Support (Refined Weights)

RULES = {
    "Cardiology": [
        "dil", "heart", "chest", "dharkan", "attack", "saans", "bp", "blood pressure",
        "دل", "دھڑکن", "سینے میں درد", "بلڈ پریشر", "سانس", "ہارٹ"
    ],
    "Emergency": [
        "accident", "khoon", "blood", "cut", "kat", "chot", "injury", "hath", "taang", "emergency", "zakhmi", "serious",
        "ایمرجنسی", "حادثہ", "خون", "زخمی", "چوٹ", "ایکسسیڈنٹ", "ایکسسیڈنٹ"
    ],
    "Orthopedic": [
        "haddi", "bone", "fracture", "joint", "kamar", "knee", "godi", "jor",
        "ہڈی", "فریکچر", "جوڑ", "کمر", "گھٹنا"
    ],
    "OPD": [
        "bukhar", "fever", "cough", "nazla", "zukaam", "headache", "sir", "thakawat", "khansi", "pet", "stomach", "pait", "pait dard", "pain", "dard",
        "بخار", "کھانسی", "نزلہ", "زکام", "سر درد", "پیٹ", "معدہ", "درد", "پین"
    ],
    "Pediatric": [
        "bacha", "child", "kid", "baby", "rota", "children",
        "بچہ", "بچے", "رو رہا ہے"
    ],
    "Maternity": [
        "pregnant", "pregnancy", "hamal", "women", "aurat", "delivery", "bacha paida",
        "حمل", "خاتون", "عورت", "ڈیلیوری"
    ],
    "Dermatology": [
        "skin", "jild", "kharish", "itch", "daane", "red", "spots", "rash",
        "جلد", "خارش", "دانے"
    ],
    "Eye": [
        "aankh", "eye", "nazar", "vision", "blind",
        "آنکھ", "نظر"
    ],
    "ENT": [
        "kan", "ear", "nose", "throat", "gala", "naak",
        "کان", "ناک", "گلا"
    ],
    "Dental": [
        "daant", "teeth", "tooth", "moun", "mouth",
        "دانت", "منہ"
    ],
    "Neurology": [
        "dimagh", "brain", "fit", "stroke", "paralysis", "falij",
        "دماغ", "فالج"
    ],
    "Urology": [
        "pishab", "urine", "kidney", "gurda",
        "پیشاب", "گردہ"
    ]
}

def predict_department(symptoms):
    symptoms = symptoms.lower()
    
    scores = {dept: 0 for dept in RULES.keys()}
    
    # Check for direct matches or keywords in symptoms
    for dept, keywords in RULES.items():
        for kw in keywords:
            if kw in symptoms:
                # Specific symptoms like 'pait' get higher weight
                if dept == "OPD" and (kw == "pet" or kw == "pait" or kw == "پیٹ"):
                    scores[dept] += 5
                elif dept == "Cardiology" and (kw == "dil" or kw == "heart" or kw == "دل"):
                    scores[dept] += 5
                else:
                    scores[dept] += 2
                
    # Find the department with the highest score
    if not any(scores.values()):
        return None

    best_dept = max(scores, key=scores.get)
    return best_dept

if __name__ == "__main__":
    print(predict_department("mujhe dil mein thora dard hai"))
    print(predict_department("میرے پیٹ میں درد ہے"))
