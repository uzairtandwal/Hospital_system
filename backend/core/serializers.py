from rest_framework import serializers
from .models import Hospital, Department, StaffProfile, Patient

class PatientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Patient
        fields = '__all__'

class DepartmentSerializer(serializers.ModelSerializer):
    current_patient_count = serializers.ReadOnlyField()
    
    class Meta:
        model = Department
        fields = ['id', 'name', 'case_type', 'status', 'wait_time_predicted', 'current_patient_count']

class HospitalSerializer(serializers.ModelSerializer):
    departments = DepartmentSerializer(many=True, read_only=True)
    
    class Meta:
        model = Hospital
        fields = ['id', 'name', 'city', 'address', 'departments']

class StaffProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = StaffProfile
        fields = '__all__'
