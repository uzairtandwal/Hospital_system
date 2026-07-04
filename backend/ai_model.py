import pandas as pd
import numpy as np
from sklearn.linear_model import LinearRegression
import joblib
import os

def train_initial_model():
    # Create synthetic data: 1000 records
    # Features: patient_count, day_of_week (0-6), hour (0-23)
    np.random.seed(42)
    data_size = 1000
    patient_count = np.random.randint(0, 50, data_size)
    hour = np.random.randint(0, 24, data_size)
    
    # Wait time formula (with some noise): 
    # 5 mins base + 3 mins per patient + (5 mins if hour is between 18-22 - peak time)
    wait_time = 5 + (3 * patient_count) + (5 * ((hour >= 18) & (hour <= 22))) + np.random.normal(0, 2, data_size)
    
    df = pd.DataFrame({
        'patient_count': patient_count,
        'hour': hour,
        'wait_time': wait_time
    })
    
    X = df[['patient_count', 'hour']]
    y = df['wait_time']
    
    model = LinearRegression()
    model.fit(X, y)
    
    # Save the model
    model_path = os.path.join(os.path.dirname(__file__), 'wait_time_model.joblib')
    joblib.dump(model, model_path)
    print(f"Model trained and saved to {model_path}")

def predict_wait_time_ai(patient_count, hour):
    model_path = os.path.join(os.path.dirname(__file__), 'wait_time_model.joblib')
    if not os.path.exists(model_path):
        train_initial_model()
    
    model = joblib.load(model_path)
    prediction = model.predict([[patient_count, hour]])
    return int(max(0, prediction[0]))

if __name__ == "__main__":
    train_initial_model()
