import datetime
from django.core.management.base import BaseCommand
from core.models import HospitalDepartment, Doctor

class Command(BaseCommand):
    help = "Seed mock doctors for all registered hospital departments with dynamic shift details"

    def handle(self, *args, **options):
        self.stdout.write("Deleting existing doctors...")
        Doctor.objects.all().delete()

        hdepts = HospitalDepartment.objects.all()
        if not hdepts.exists():
            self.stdout.write(self.style.WARNING("No hospital departments found in database! Please register departments first."))
            return

        self.stdout.write(f"Found {hdepts.count()} hospital departments. Seeding doctors...")

        # Doctor templates by department type
        doctor_templates = {
            "cardiology": [
                {"name": "Dr. Arshad Khan", "specialty": "Cardiology", "start_time": datetime.time(9, 0), "end_time": datetime.time(13, 0), "days": "Mon-Fri"},
                {"name": "Dr. Sana Alvi", "specialty": "Cardiology", "start_time": datetime.time(14, 0), "end_time": datetime.time(17, 0), "days": "Mon-Thu"}
            ],
            "orthopedic": [
                {"name": "Dr. Tariq Mahmood", "specialty": "Orthopedics", "start_time": datetime.time(9, 0), "end_time": datetime.time(14, 0), "days": "Mon-Sat"},
                {"name": "Dr. Zainab Riaz", "specialty": "Orthopedics", "start_time": datetime.time(15, 0), "end_time": datetime.time(19, 0), "days": "Sat-Sun"}
            ],
            "dermatology": [
                {"name": "Dr. Bilal Asif", "specialty": "Dermatology", "start_time": datetime.time(10, 0), "end_time": datetime.time(16, 0), "days": "Mon-Fri"},
                {"name": "Dr. Fiza Batool", "specialty": "Dermatology", "start_time": datetime.time(14, 0), "end_time": datetime.time(18, 0), "days": "Sat-Sun"}
            ],
            "opd": [
                {"name": "Dr. Fatima Shah", "specialty": "General Medicine", "start_time": datetime.time(8, 0), "end_time": datetime.time(14, 0), "days": "Daily"},
                {"name": "Dr. Usman Yusuf", "specialty": "General Medicine", "start_time": datetime.time(14, 0), "end_time": datetime.time(20, 0), "days": "Daily"}
            ],
            "general": [
                {"name": "Dr. Fatima Shah", "specialty": "General Medicine", "start_time": datetime.time(8, 0), "end_time": datetime.time(14, 0), "days": "Daily"},
                {"name": "Dr. Usman Yusuf", "specialty": "General Medicine", "start_time": datetime.time(14, 0), "end_time": datetime.time(20, 0), "days": "Daily"}
            ],
            "emergency": [
                {"name": "Dr. Hamza Ali", "specialty": "Emergency Medicine", "start_time": datetime.time(0, 0), "end_time": datetime.time(8, 0), "days": "Daily"},
                {"name": "Dr. Maryam Jamil", "specialty": "Emergency Medicine", "start_time": datetime.time(8, 0), "end_time": datetime.time(16, 0), "days": "Daily"},
                {"name": "Dr. Raza Shah", "specialty": "Emergency Medicine", "start_time": datetime.time(16, 0), "end_time": datetime.time(23, 59), "days": "Daily"}
            ],
            "pediatric": [
                {"name": "Dr. Ayesha Malik", "specialty": "Pediatrics", "start_time": datetime.time(11, 0), "end_time": datetime.time(15, 0), "days": "Mon-Fri"}
            ],
            "maternity": [
                {"name": "Dr. Nabila Yasmin", "specialty": "Gynecology & Obstetrics", "start_time": datetime.time(9, 0), "end_time": datetime.time(13, 0), "days": "Mon-Sat"}
            ]
        }

        seeded_count = 0
        for hd in hdepts:
            dept_name_lower = hd.department.name.lower()
            
            # Find template key
            template_key = "general"
            for key in doctor_templates.keys():
                if key in dept_name_lower:
                    template_key = key
                    break
                    
            templates = doctor_templates.get(template_key, doctor_templates["general"])
            
            for temp in templates:
                Doctor.objects.create(
                    name=temp["name"],
                    specialty=temp["specialty"],
                    hospital_department=hd,
                    start_time=temp["start_time"],
                    end_time=temp["end_time"],
                    days=temp["days"],
                    is_available=True
                )
                seeded_count += 1
                
        self.stdout.write(self.style.SUCCESS(f"Successfully seeded {seeded_count} doctors!"))
