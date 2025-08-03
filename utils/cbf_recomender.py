import pandas as pd
import joblib
import numpy as np
import os

# Path file
TFIDF_PATH = os.path.join("model", "tfidf_vectorizer_cbf.pkl")
MATRIX_PATH = os.path.join("model", "tfidf_matrix.npy")
SIM_PATH = os.path.join("model", "cosine_similarity_matrix.npy")
DATA_PATH = os.path.join("model", "cbf_cleaned_dataset.csv")

# Load data
vectorizer = joblib.load(TFIDF_PATH)
tfidf_matrix = np.load(MATRIX_PATH)
cosine_sim = np.load(SIM_PATH)
df = pd.read_csv(DATA_PATH)

# Buat mapping judul ke index
indices = pd.Series(df.index, index=df['judul']).drop_duplicates()

def get_recommendation(title, max_durasi=15, top_n=5):
    """
    Menerima judul konten dan durasi maksimal (menit),
    lalu mengembalikan list rekomendasi konten serupa
    """
    if title not in indices:
        return {"error": "Judul tidak ditemukan dalam dataset."}

    idx = indices[title]
    sim_scores = list(enumerate(cosine_sim[idx]))

    # Urutkan berdasarkan skor similarity
    sim_scores = sorted(sim_scores, key=lambda x: x[1], reverse=True)
    
    # Ambil index dokumen teratas (kecuali dirinya sendiri)
    sim_indices = [i for i, score in sim_scores if i != idx and df.loc[i, 'durasi_angka'] <= max_durasi]
    sim_indices = sim_indices[:top_n]

    hasil = df.iloc[sim_indices][['judul', 'durasi_menit', 'Deskripsi']]
    return hasil.to_dict(orient="records")
