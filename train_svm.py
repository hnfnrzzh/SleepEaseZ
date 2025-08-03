import pandas as pd
from sklearn.svm import LinearSVC
from sklearn.preprocessing import LabelEncoder
from sklearn.model_selection import train_test_split
import joblib
import os

# Load dataset
df = pd.read_csv("data/PSQI_dataset.csv")  # <-- sesuaikan path

# Fitur: 7 komponen PSQI
X = df[['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7']]

# Label
y = df['Kualitas Tidur']  # atau 'kelas' → sesuaikan nama kolom kamu

# Encode label (baik → 0, buruk → 1, dsb.)
le = LabelEncoder()
y_encoded = le.fit_transform(y)

# Split data
X_train, X_test, y_train, y_test = train_test_split(X, y_encoded, test_size=0.2, random_state=42)

# Latih model
model = LinearSVC()
model.fit(X_train, y_train)

# Evaluasi cepat
print("Akurasi training:", model.score(X_train, y_train))
print("Akurasi testing :", model.score(X_test, y_test))

# Simpan model & encoder
os.makedirs("model", exist_ok=True)
joblib.dump(model, "model/model_svm.pkl")
joblib.dump(le, "model/label_encoder.pkl")

print("✅ Model dan label encoder berhasil disimpan ke folder /model")
