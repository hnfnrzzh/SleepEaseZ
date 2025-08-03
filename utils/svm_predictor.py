import joblib
import os
import numpy as np

# Path model dan encoder
MODEL_PATH = os.path.join("model", "model_svm.pkl")
ENCODER_PATH = os.path.join("model", "label_encoder.pkl")

# Load model & label encoder
svm_model = joblib.load(MODEL_PATH)
label_encoder = joblib.load(ENCODER_PATH)

def predict_psqi(input_dict):
    """
    Menerima input dictionary dengan 7 komponen PSQI (C1 - C7)
    Contoh:
    {
        'C1': 1, 'C2': 1, 'C3': 2,
        'C4': 1, 'C5': 0, 'C6': 1, 'C7': 1
    }
    """
    try:
        # Ambil nilai fitur sesuai urutan C1 - C7
        features = [input_dict[f'C{i}'] for i in range(1, 8)]
        X = np.array([features])  # Bentuk array 2D

        # Prediksi dan decode label
        y_pred = svm_model.predict(X)
        label = label_encoder.inverse_transform(y_pred)[0]

        return label

    except KeyError as e:
        return f"❌ Input tidak lengkap. Kurang: {e}"
