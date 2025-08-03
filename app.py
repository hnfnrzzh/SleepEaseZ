# app.py

# 1. IMPOR LIBRARY
# =========================================================
from flask import Flask, render_template, request, redirect, url_for, session, jsonify
from firebase_admin import credentials, initialize_app, auth, exceptions # Tambah 'exceptions'
from firebase_admin import firestore 
import datetime
from pytz import timezone
import random
import pickle
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import joblib
import pandas as pd # Pastikan ini diimpor
import traceback # <-- TAMBAHKAN INI

# 2. INISIALISASI APLIKASI & KONEKSI
# =========================================================
app = Flask(__name__)
app.config['SECRET_KEY'] = 'kunci_rahasia_anda_yang_sangat_kuat_dan_unik' # PASTIKAN INI ADA & UNIK

# Inisialisasi Firebase Admin SDK
try:
    cred = credentials.Certificate("firebase-key.json")
    initialize_app(cred)
    db = firestore.client()
    print("✅ Inisialisasi Firebase berhasil.")
except Exception as e:
    print(f"🔴 GAGAL inisialisasi Firebase: {e}")
    db = None

# Muat Model SVM
model_svm = None
label_mapping = None
try:
    model_svm = joblib.load('models/model_svm_final.pkl')
    label_mapping = joblib.load('models/label_mapping_final.pkl')
    print("✅ Model SVM berhasil dimuat.")
except Exception as e:
    print(f"🔴 GAGAL memuat model SVM atau label mapping: {e}")

# Variabel Global untuk Model CBF
tfidf_vectorizer = None
audio_data_for_cbf = [] 
tfidf_matrix = None     

# Fungsi untuk memuat Model CBF dan Data Audio (DIPANGGIL SAAT APLIKASI DIMULAI)
def load_cbf_model():
    global tfidf_vectorizer, audio_data_for_cbf, tfidf_matrix
    if not db: # Pastikan db terinisialisasi sebelum memuat CBF
        print("🔴 Database belum terinisialisasi, tidak dapat memuat model CBF.")
        return

    try:
        with open('models/tfidf_vectorizer.pkl', 'rb') as f:
            tfidf_vectorizer = pickle.load(f)
        print("✅ TF-IDF Vectorizer berhasil dimuat.")

        audios_ref = db.collection('audios').get()
        raw_audio_texts = [] 

        for audio_doc in audios_ref:
            audio_dict = audio_doc.to_dict()
            audio_dict['id'] = audio_doc.id 
            audio_data_for_cbf.append(audio_dict) 
            
            audio_dict['creator'] = audio_dict.get('creator', 'N/A') 
            combined_text = (audio_dict.get('description', '') + ' ' +
                             ' '.join(audio_dict.get('tags', []))).strip()
            raw_audio_texts.append(combined_text)

        tfidf_matrix = tfidf_vectorizer.transform(raw_audio_texts)
        print(f"✅ Berhasil membuat matriks TF-IDF untuk {len(audio_data_for_cbf)} audio.")

    except Exception as e:
        print(f"🔴 Gagal memuat model CBF atau data audio: {e}")

# Panggil fungsi ini saat aplikasi Flask dimulai
load_cbf_model()


# =========================================================
# BAGIAN 3: FUNGSI-FUNGSI PEMBANTU UNTUK KALKULASI SKOR PSQI
# =========================================================
def skor_c1(jawaban):
    peta = {'Sangat Baik': 0, 'Cukup Baik': 1, 'Cukup Buruk': 2, 'Sangat Buruk': 3}
    return peta.get(jawaban, 0)

def skor_latensi(jawaban_menit, jawaban_frekuensi):
    skor_menit = 0
    if 16 <= jawaban_menit <= 30: skor_menit = 1
    elif 31 <= jawaban_menit <= 60: skor_menit = 2
    elif jawaban_menit > 60: skor_menit = 3
    
    peta_frekuensi = {'Tidak Pernah': 0, 'Jarang (1x seminggu)': 1, 'Cukup Sering (2x seminggu)': 2, 'Sangat Sering (≥3x seminggu)': 3}
    skor_freq = peta_frekuensi.get(jawaban_frekuensi, 0)
    
    total = skor_menit + skor_freq
    if total == 0: return 0
    elif 1 <= total <= 2: return 1
    elif 3 <= total <= 4: return 2
    else: return 3

def skor_c3(jawaban_jam):
    if jawaban_jam > 7: return 0
    elif 6 <= jawaban_jam <= 7: return 1
    elif 5 <= jawaban_jam < 6: return 2
    else: return 3

def skor_c4(jawaban_jam_tidur, jawaban_jam_bangun, jawaban_durasi_aktual):
    try:
        waktu_tidur = datetime.strptime(jawaban_jam_tidur, '%H:%M')
        waktu_bangun = datetime.strptime(jawaban_jam_bangun, '%H:%M')
        
        # Penanganan kasus tidur lewat tengah malam
        if waktu_bangun < waktu_tidur:
            waktu_bangun += datetime.timedelta(days=1) # Tambah 1 hari ke waktu bangun

        durasi_di_ranjang_menit = (waktu_bangun - waktu_tidur).total_seconds() / 60
        
        if durasi_di_ranjang_menit <= 0: return 0 # Hindari pembagian nol atau durasi negatif
        
        efisiensi = (jawaban_durasi_aktual * 60 / durasi_di_ranjang_menit) * 100
        
        if efisiensi >= 85: return 0
        elif 75 <= efisiensi < 85: return 1
        elif 65 <= efisiensi < 75: return 2
        else: return 3
    except Exception as e: # Tangkap exception spesifik
        print(f"Error di skor_c4: {e}")
        return 0 # Fallback jika format waktu salah

def skor_c5(jawaban_gangguan):
    peta = {'Tidak Pernah': 0, 'Jarang (1x seminggu)': 1, 'Cukup Sering (2x seminggu)': 2, 'Sangat Sering (≥3x seminggu)': 3}
    total = sum(peta.get(ans, 0) for ans in jawaban_gangguan.values())
    
    if total == 0: return 0
    elif 1 <= total <= 9: return 1
    elif 10 <= total <= 18: return 2
    else: return 3

def skor_c6(jawaban):
    peta = {'Tidak Pernah': 0, 'Jarang (1x seminggu)': 1, 'Cukup Sering (2x seminggu)': 2, 'Sangat Sering (≥3x seminggu)': 3}
    return peta.get(jawaban, 0)

def skor_c7(jawaban_mengantuk, jawaban_semangat):
    peta = {'Tidak Pernah': 0, 'Jarang (1x seminggu)': 1, 'Cukup Sering (2x seminggu)': 2, 'Sangat Sering (≥3x seminggu)': 3}
    skor_mengantuk = peta.get(jawaban_mengantuk, 0)
    
    peta_semangat = {'Tidak ada masalah': 0, 'Hanya sedikit masalah': 1, 'Cukup menjadi masalah': 2, 'Sangat menjadi masalah': 3}
    skor_semangat = peta_semangat.get(jawaban_semangat, 0)
    
    total = skor_mengantuk + skor_semangat
    if total == 0: return 0
    elif 1 <= total <= 2: return 1
    elif 3 <= total <= 4: return 2
    else: return 3

# Fungsi untuk menentukan insight dan tag rekomendasi (get_psqi_insights_and_tags)
def get_psqi_insights_and_tags(psqi_score, psqi_answers):
    """Menentukan pesan insight dan tag rekomendasi berdasarkan skor dan jawaban PSQI."""
    insight_message = "Analisis AI kami menyimpulkan bahwa pola tidur Anda saat ini masuk dalam kategori "
    recommended_tags = []

    if psqi_score >= 8: # Asumsi skor 8 ke atas buruk (sesuaikan cutoff PSQI Anda)
        insight_message += "kurang baik. Tantangan utama yang terdeteksi:"
        if psqi_answers.get('latensi_menit', 0) > 30:
            insight_message += " butuh waktu lama untuk terlelap."
            recommended_tags.extend(['relaksasi', 'meditasi', 'musik tenang'])
        if psqi_answers.get('gangguan', {}).get('terbangun_tengah_malam', 'Tidak Pernah') != 'Tidak Pernah':
            insight_message += " sering terbangun di malam hari."
            recommended_tags.extend(['suara alam', 'deep sleep', 'sleep stories'])
        if psqi_answers.get('durasi_jam', 0) < 6.5:
            insight_message += " durasi tidur kurang optimal."
            recommended_tags.extend(['meditasi', 'suara alam', 'sleep stories'])
        
        if not recommended_tags:
             recommended_tags.extend(['relaksasi', 'tidur nyenyak'])

        if psqi_score > 15:
            insight_message += " Ini kondisi yang memerlukan perhatian serius."
            recommended_tags.extend(['relaksasi', 'meditasi', 'suara alam', 'deep sleep'])

    else:
        insight_message += "baik. Pertahankan kualitas tidur Anda!"
        recommended_tags.extend(['deep sleep', 'suara alam', 'tidur nyenyak'])
    
    recommended_tags = list(set(recommended_tags))[:3]

    return insight_message, recommended_tags


# =========================================================
# BAGIAN 4: FUNGSI-FUNGSI PEMBANTU UNTUK DATA BERANDA & PERPUSTAKAAN
# =========================================================
def get_beranda_data(user_id=None):
    """Menyiapkan semua data yang dibutuhkan untuk halaman Beranda."""
    if not db:
        return {"error": "Koneksi database gagal"}

    tz_jakarta = timezone('Asia/Jakarta')
    current_hour = datetime.datetime.now(tz_jakarta).hour
    greeting = "Selamat Malam"
    if 5 <= current_hour < 12: greeting = "Selamat Pagi"
    elif 12 <= current_hour < 15: greeting = "Selamat Siang"
    elif 15 <= current_hour < 18: greeting = "Selamat Sore"

    rekomendasi_list = []
    populer_list = []
    favorit_list = []
    show_psqi_banner = True

    if user_id:
        try:
            user_doc = db.collection('users').document(user_id).get()
            if user_doc.exists:
                user_data = user_doc.to_dict()
                # Periksa apakah ada hasil PSQI dan kapan terakhir diambil
                if 'psqiResult' in user_data and 'psqiTestDate' in user_data:
                    last_test_timestamp = user_data['psqiTestDate']
                    
                    # Konversi Firebase Timestamp ke objek datetime Python
                    # Pastikan last_test_timestamp adalah objek Timestamp dari Firebase
                    if hasattr(last_test_timestamp, 'timestamp'): # Cek jika ini objek Timestamp Firebase
                        last_test_datetime = datetime.fromtimestamp(last_test_timestamp.timestamp(), tz=timezone('UTC'))
                    else: # Jika mungkin hanya datetime object atau string
                        # Ini adalah fallback, sesuaikan jika format penyimpanan berbeda
                        print("Peringatan: psqiTestDate bukan Firebase Timestamp.")
                        last_test_datetime = datetime.now(tz=timezone('UTC')) # Anggap saja baru jika format salah
                    
                    # Gunakan timezone yang sama untuk perbandingan
                    now = datetime.now(tz=timezone('UTC')) 
                    
                    time_difference = now - last_test_datetime
                    
                    # Tentukan batas waktu (misal 30 hari atau 4 minggu)
                    if time_difference.days < 28: # Jika kurang dari 30 hari sejak tes terakhir
                        show_psqi_banner = False # Sembunyikan banner
                    else:
                        show_psqi_banner = True # Tampilkan banner jika sudah lebih dari 30 hari
                
                # Jika psqiResult ada tapi psqiTestDate tidak ada, atau sebaliknya, anggap sudah tes
                elif 'psqiResult' in user_data or 'psqiTestDate' in user_data:
                    show_psqi_banner = False
                
                # --- Ambil tag rekomendasi PSQI jika ada dan gunakan untuk rekomendasi personal ---
            user_recommended_tags = user_data.get('recommendedPsqiTags', [])
            if user_recommended_tags:
                # Panggil fungsi helper yang mengambil audio berdasarkan tags
                # Pastikan get_audios_by_tags sudah terdefinisi di app.py
                rekomendasi_list = get_audios_by_tags(user_recommended_tags, limit=6)
                print(f"DEBUG: Rekomendasi personal AI untuk {user_id}: {len(rekomendasi_list)} item.")

        except Exception as e:
            print(f"Gagal memeriksa status PSQI terbaru: {e}")
            show_psqi_banner = True # Tampilkan saja jika ada error cek status
            
    try:
        all_audios = audio_data_for_cbf # Gunakan data yang sudah dimuat di awal aplikasi

        if all_audios:
            # Periksa apakah ada audio dengan play_count yang valid
            if any(audio.get('play_count') is not None for audio in all_audios):
                populer_list = sorted(all_audios, key=lambda x: x.get('play_count', 0), reverse=True)[:4]
            else:
                populer_list = random.sample(all_audios, min(len(all_audios), 6))

            # --- JIKA REKOMENDASI LIST BELUM TERISI DARI PSQI, BARU ISI DENGAN ACAK ---
            if not rekomendasi_list: # Jika user_recommended_tags tidak ada atau kosong
                rekomendasi_list = random.sample(all_audios, min(len(all_audios), 6))
        
        if user_id:
            user_favorites_ref = db.collection('users').document(user_id).collection('favorites').stream()
            favorite_audio_ids = []
            for fav_doc in user_favorites_ref:
                favorite_audio_ids.append(fav_doc.id)
            
            for audio_id in favorite_audio_ids:
                found_audio = next((audio for audio in all_audios if audio['id'] == audio_id), None)
                if found_audio:
                    favorit_list.append(found_audio)
            
            favorit_list = favorit_list[:4]
    except Exception as e:
        print(f"Error fetching beranda content: {e}")
        rekomendasi_list = []
        populer_list = []
        favorit_list = []

    return {
        "greeting": greeting,
        "rekomendasi": rekomendasi_list,
        "populer": populer_list,
        "favorit": favorit_list,
        "show_psqi_banner": show_psqi_banner
    }

def get_perpustakaan_data():
    """Menyiapkan data untuk halaman Perpustakaan, maks 6 item per kategori."""
    if not db:
        return {"categorized_audios": {}}

    categorized_audios = {}
    categories_to_show = ['Musik', 'Meditasi', 'ASMR', 'Cerita Tidur'] 

    try:
        for category in categories_to_show:
            audios_ref = db.collection('audios').where('category', '==', category).limit(6).stream()
            
            audio_list = []
            for audio in audios_ref:
                audio_data = audio.to_dict()
                audio_data['id'] = audio.id
                audio_list.append(audio_data)
            
            if audio_list:
                categorized_audios[category] = audio_list
                
    except Exception as e:
        print(f"Error fetching perpustakaan content: {e}")
    
    return {"categorized_audios": categorized_audios}

def get_category_data(category_name):
    """Menyiapkan data untuk halaman kategori tertentu."""
    if not db:
        return {"error": "Koneksi database gagal"}

    category_audios = []
    try:
        audios_ref = db.collection('audios').where('category', '==', category_name).stream()
        
        for audio in audios_ref:
            audio_data = audio.to_dict()
            audio_data['id'] = audio.id
            category_audios.append(audio_data)
            
    except Exception as e:
        print(f"Error fetching category content for {category_name}: {e}")
        
    return {"category_name": category_name, "audios": category_audios}

def get_audios_by_tags(tags, limit=10):
    """
    Mencari audio berdasarkan tags menggunakan TF-IDF kesamaan kosinus.
    Mencari 10 audio teratas yang paling mirip dengan kombinasi tags yang diberikan.
    """
    if not tfidf_vectorizer or tfidf_matrix is None or not audio_data_for_cbf:
        print("Peringatan: Model CBF belum dimuat untuk get_audios_by_tags.")
        # Coba muat ulang jika belum ada, atau return kosong
        load_cbf_model() 
        if not tfidf_vectorizer or tfidf_matrix is None or not audio_data_for_cbf:
            return [] # Gagal memuat, kembalikan list kosong

    if not tags:
        return [] # Jika tidak ada tags, kembalikan kosong

    try:
        # Gabungkan tags yang diberikan menjadi satu string query
        query_text = ' '.join(tags).lower()
        
        # Transformasi teks query ke vektor TF-IDF
        query_vector = tfidf_vectorizer.transform([query_text])

        # Hitung kesamaan kosinus antara query_vector dan semua vektor di tfidf_matrix
        cosine_similarities = cosine_similarity(query_vector, tfidf_matrix).flatten()

        # Buat list tuple (kesamaan, indeks) dan sortir
        similar_audios = []
        for i, score in enumerate(cosine_similarities):
            similar_audios.append((score, i)) # Sertakan semua, bahkan jika kemiripan rendah

        similar_audios = sorted(similar_audios, key=lambda x: x[0], reverse=True)

        recommended_list = []
        seen_ids = set() # Untuk menghindari duplikasi jika ada audio yang sangat mirip
        
        for score, index in similar_audios:
            audio_info = audio_data_for_cbf[index]
            # Filter hanya audio dengan skor kemiripan di atas batas tertentu (misal 0.1)
            # Dan hindari duplikasi
            if score > 0.1 and audio_info['id'] not in seen_ids: # Sesuaikan batas kemiripan
                recommended_list.append({
                    'id': audio_info['id'],
                    'title': audio_info.get('title', 'Unknown Title'),
                    'imageUrl': audio_info.get('imageUrl', 'default_image.jpg'),
                    'creator': audio_info.get('creator', 'N/A'),
                    'score': float(score) # Pastikan score bisa di-serialize ke JSON
                })
                seen_ids.add(audio_info['id'])
            if len(recommended_list) >= limit: # Batasi jumlah hasil
                break
        
        return recommended_list

    except Exception as e:
        print(f"Error saat mendapatkan audio berdasarkan tags: {e}")
        import traceback
        traceback.print_exc()
        return []

# =========================================================
# BAGIAN 5: ROUTE API & HALAMAN (DEKORATOR @app.route)
# =========================================================

# --- Rute API (untuk JavaScript & Prediksi) ---
@app.route('/api/predict/psqi', methods=['POST'])
def predict_psqi():
    if not model_svm or not label_mapping:
        return jsonify({'error': 'Model tidak berhasil dimuat.'}), 503
        
    try:
        data = request.json
        user_id = data.get('userId')
        answers = data.get('answers') # 'answers' adalah dictionary dari frontend
        if not user_id or not answers:
            return jsonify({'error': 'Data tidak lengkap.'}), 400

        # Panggil semua fungsi kalkulasi dengan data dari form
        c1 = skor_c1(answers['kualitas_tidur'])
        c2 = skor_latensi(answers['latensi_menit'], answers['gangguan']['frekuensi_sulit_tidur'])
        c3 = skor_c3(answers['durasi_jam'])
        c4 = skor_c4(answers['jam_tidur'], answers['jam_bangun'], answers['durasi_jam'])
        c5 = skor_c5(answers['gangguan']) # 'gangguan' harusnya dictionary berisi 9 jawaban
        c6 = skor_c6(answers['obat_tidur'])
        c7 = skor_c7(answers['mengantuk_siang'], answers['semangat_rendah'])

        psqi_component_scores = [c1, c2, c3, c4, c5, c6, c7] # Ubah nama variabel untuk lebih jelas

        # =========================================================
        #   PERBAIKAN KUNCI ADA DI SINI: HITUNG SKOR TOTAL PSQI
        # =========================================================
        psqi_score_total = sum(psqi_component_scores) # Hitung total skor PSQI

        # Buat DataFrame untuk prediksi SVM
        nama_kolom = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7']
        input_df = pd.DataFrame([psqi_component_scores], columns=nama_kolom)

        # Lakukan prediksi SVM
        prediction_numeric = model_svm.predict(input_df)[0]
        prediction_label = label_mapping.get(prediction_numeric, "Tidak Diketahui")

        # --- DAPATKAN WAWASAN DAN TAG REKOMENDASI DARI FUNGSI HELPER ---
        insight_message, recommended_tags = get_psqi_insights_and_tags(psqi_score_total, answers)

        # Simpan hasil ke Firestore
        user_doc_ref = db.collection('users').document(user_id)
        user_doc_ref.set({ # Gunakan .set dengan merge=True
            'psqiScore': psqi_score_total, # Simpan skor total
            'psqiResult': prediction_label,
            'psqiTestDate': firestore.SERVER_TIMESTAMP,
            'psqiAnswers': answers,
            'recommendedPsqiTags': recommended_tags # Simpan jawaban mentah juga untuk analisis lebih lanjut
        }, merge= True) # Penting: Gunakan merge=True agar tidak menimpa field lain

        # --- KEMBALIKAN SEMUA DATA YANG DIHARAPKAN FRONTEND ---
        return jsonify({
            'psqi_score': psqi_score_total, # Kirim skor total
            'sleep_quality': prediction_label, # Kirim label prediksi SVM
            'insight_message': insight_message, # Kirim pesan wawasan
            'recommended_tags': recommended_tags # Kirim tag rekomendasi
        })

    except Exception as e:
        print(f"Error saat prediksi PSQI: {e}")
        # Cetak traceback penuh untuk debugging
        import traceback
        traceback.print_exc()
        return jsonify({'error': f'Terjadi kesalahan saat memproses data: {str(e)}'}), 500

@app.route('/api/recommend/<audio_id>', methods=['GET'])
def get_recommendations(audio_id):
    if tfidf_vectorizer is None or tfidf_matrix is None or not audio_data_for_cbf:
        # Jika model belum dimuat, coba muat ulang (opsional, tapi bisa bantu jika startup gagal)
        load_cbf_model() # Coba muat ulang jika belum ada
        if tfidf_vectorizer is None or tfidf_matrix is None or not audio_data_for_cbf:
            return jsonify({"error": "Model CBF belum dimuat atau data audio kosong."}), 500

    try:
        # Temukan audio yang sedang diputar (query audio)
        query_audio = next((audio for audio in audio_data_for_cbf if audio['id'] == audio_id), None)
        if not query_audio:
            return jsonify({"error": "Audio tidak ditemukan untuk rekomendasi."}), 404

        query_text = (query_audio.get('description', '') + ' ' +
                 ' '.join(query_audio.get('tags', []))).strip()

        query_vector = tfidf_vectorizer.transform([query_text])

        cosine_similarities = cosine_similarity(query_vector, tfidf_matrix).flatten()

        similar_audios = []
        for i, score in enumerate(cosine_similarities):
            # Jangan rekomendasikan audio itu sendiri (score 1.0)
            if audio_data_for_cbf[i]['id'] != audio_id:
                similar_audios.append((score, i))

        similar_audios = sorted(similar_audios, key=lambda x: x[0], reverse=True)

        top_n = 5
        recommended_audios = []
        for score, index in similar_audios[:top_n]:
            recommended_audios.append({
                'id': audio_data_for_cbf[index]['id'],
                'title': audio_data_for_cbf[index].get('title', 'Unknown Title'),
                'imageUrl': audio_data_for_cbf[index].get('imageUrl', 'default_image.jpg'),
                'score': float(score)
            })

        return jsonify(recommended_audios)

    except Exception as e:
        print(f"Error saat menghasilkan rekomendasi: {e}")
        return jsonify({"error": f"Gagal menghasilkan rekomendasi: {str(e)}"}), 500

@app.route('/api/recommend_by_tags', methods=['POST']) # Menggunakan POST karena body-nya ada tags
def recommend_by_tags():
    if not tfidf_vectorizer or tfidf_matrix is None or not audio_data_for_cbf:
        load_cbf_model() 
        if not tfidf_vectorizer or tfidf_matrix is None or not audio_data_for_cbf:
             return jsonify({"error": "Model CBF belum dimuat."}), 500

    try:
        data = request.get_json()
        tags_from_frontend = data.get('tags', []) # Menerima list tags dari frontend
        
        if not tags_from_frontend:
            # Jika tidak ada tags, bisa berikan rekomendasi umum atau kosong
            return jsonify([]) # Kembalikan list kosong

        recommended_audios = get_audios_by_tags(tags_from_frontend, limit=10) # Ambil 10 rekomendasi
        
        return jsonify(recommended_audios)

    except Exception as e:
        print(f"Error saat menghasilkan rekomendasi berdasarkan tags: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Gagal menghasilkan rekomendasi: {str(e)}"}), 500

# --- Rute API (untuk JavaScript & Prediksi) ---
@app.route('/api/content/dashboard', methods=['GET'])
def api_dashboard_content():
    """API endpoint untuk memuat konten beranda via AJAX."""
    user_id = None
    # Anda perlu mendapatkan user_id di sini karena ini adalah endpoint API
    # Ini sama dengan bagaimana Anda mendapatkan user_id di rute /dashboard
    # Misalnya, dari token ID Firebase Auth di header Authorization
 
    # Contoh mendapatkan user_id dari header Authorization (jika Anda mengimplementasikannya)
    # Anda mungkin sudah punya logic ini di middleware atau @app.before_request
    auth_header = request.headers.get('Authorization')
    if auth_header and auth_header.startswith('Bearer '):
        id_token = auth_header.split('Bearer ')[1]
        try:
            decoded_token = auth.verify_id_token(id_token)
            user_id = decoded_token['uid']
        except Exception as e:
            print(f"Error memverifikasi token di api_dashboard_content: {e}")
            # Tangani error token jika diperlukan, mungkin return 401 Unauthorized
            # return jsonify({"error": "Unauthorized"}), 401
    else:
        # Jika tidak ada token (pengguna tidak login), user_id akan tetap None
        print("Peringatan: Akses /api/content/dashboard tanpa token auth.")

    data = get_beranda_data(user_id=user_id) # Panggil helper function Anda
    return render_template('partials/beranda_content.html', **data) # Render partial HTMLnya

@app.route('/api/content/beranda')
def beranda_content():
    """Rute API untuk navigasi instan."""
    user_id = None
    try:
        # Ambil dan verifikasi token dari frontend untuk mendapatkan user_id
        id_token = request.headers.get('Authorization').split('Bearer ')[1]
        decoded_token = auth.verify_id_token(id_token)
        user_id = decoded_token['uid']
    except Exception as e:
        print(f"Info: Gagal verifikasi token atau user belum login. {e}")

    # Panggil fungsi bantuan dengan user_id yang didapat (bisa None)
    data = get_beranda_data(user_id=user_id)
    return render_template('partials/beranda_content.html', **data)

@app.route('/api/content/tes_psqi', methods=['GET']) # <--- URL API yang dipanggil main.js
def api_tes_psqi_content():
    """API endpoint untuk memuat partial HTML halaman tes PSQI via AJAX."""
    return render_template('partials/tes_psqi_content.html') # Render template PARTIAL

@app.route('/api/content/perpustakaan', methods=['GET'])
def api_perpustakaan_content():
    """API endpoint untuk memuat konten perpustakaan via AJAX."""
    data = get_perpustakaan_data() # Panggil helper function Anda
    return render_template('partials/perpustakaan_content.html', **data)

@app.route('/api/content/category/<category_name>', methods=['GET'])
def api_category_page(category_name):
    """API endpoint untuk memuat konten halaman kategori via AJAX."""
    data = get_category_data(category_name)
    # Anda perlu membuat partial HTML baru untuk menampilkan semua audio di kategori
    # misalnya 'partials/category_content.html'
    return render_template('partials/category_content.html', **data)

@app.route('/api/content/jurnal')
def jurnal_content():
    return render_template('partials/jurnal_content.html')

@app.route('/api/content/profil')
def profil_content():
    return render_template('partials/profil_content.html')

@app.route('/predict/onboarding', methods=['POST'])
def predict_onboarding():
    try:
        data = request.get_json()
        user_id = data.get('userId')
        onboarding_answers = data.get('answers') # Asumsi frontend mengirim object 'answers'

        if not user_id or not onboarding_answers:
            return jsonify({'error': 'Data onboarding tidak lengkap.'}), 400
        
        # Validasi tambahan untuk memastikan semua step ada (opsional)
        # if not all(key in onboarding_answers for key in ['step1', 'step2', 'step3', 'step4']):
        #     return jsonify({'error': 'Jawaban kuesioner tidak lengkap.'}), 400

        # Simpan jawaban onboarding ke Firestore
        user_doc_ref = db.collection('users').document(user_id)
        user_doc_ref.set({
            'onboardingCompleted': True, # Tandai onboarding sudah selesai
            'onboardingAnswers': onboarding_answers # Simpan jawaban mentah
            # Anda bisa juga menyimpan preferensi awal di sini, misal:
            # 'initial_preference_tags': ['relaksasi', 'meditasi'] berdasarkan jawaban
        }, {merge: True}) # Gunakan merge=True agar tidak menimpa data user lain

        # Berikan respons berhasil (misalnya, redirect ke dashboard)
        return jsonify({
            'message': 'Onboarding berhasil disimpan. Mengarahkan ke dashboard.',
            'redirect': url_for('dashboard') # Beritahu frontend untuk redirect
        })

    except Exception as e:
        print(f"Error saat memproses onboarding: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': f'Terjadi kesalahan saat memproses onboarding: {str(e)}'}), 500.
    pass

# 5. RUTE "PINTU MASUK" (USER-FACING URLS)
# =========================================================
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/onboarding')
def onboarding():
    return render_template('onboarding.html')

@app.route('/dashboard')
def dashboard(): # Menggunakan nama fungsi 'dashboard' agar sesuai dengan url_for('dashboard')
    user_id = None
    try:
        if 'user_id' in session:
            user_id = session['user_id']
        elif 'Authorization' in request.headers:
            id_token = request.headers['Authorization'].split('Bearer ')[1]
            decoded_token = auth.verify_id_token(id_token)
            user_id = decoded_token['uid']
    except exceptions.FirebaseError as e:
        print(f"Error getting user_id for dashboard: {e}")
        return redirect(url_for('login_page')) # Pastikan 'login_page' adalah nama endpoint yang benar

# Panggil fungsi bantuan dengan user_id (yang mungkin None)
    data = get_beranda_data(user_id=user_id) # Ini akan mengembalikan dict termasuk 'favorit'

     # Kirimkan data ke template, termasuk active_page
    return render_template('dashboard.html', active_page='beranda', **data)

        # Pastikan juga route user-facing
    @app.route('/tes_psqi') # Pastikan ini juga menggunakan HYPHEN
    def tes_psqi_page():
        return render_template('tes_psqi.html', active_page='beranda')

@app.route('/perpustakaan')
def perpustakaan_page():
    # Panggil fungsi bantuan untuk mendapatkan data
    data = get_perpustakaan_data()
    return render_template('perpustakaan.html', active_page='perpustakaan', **data)

@app.route('/jurnal')
def jurnal_page():
    return render_template('jurnal.html', active_page='jurnal')

@app.route('/api/jurnal/stats')
def jurnal_stats():
    user_id = None
    try:
        auth_header = request.headers.get('Authorization')
        if not auth_header:
            raise ValueError('Header Authorization tidak ada')

        id_token = auth_header.split('Bearer ')[1]
        decoded_token = auth.verify_id_token(id_token)
        user_id = decoded_token['uid']
    except Exception as e:
        print(f"Error verifikasi token: {e}")
        return jsonify({'error': 'User tidak terautentikasi'}), 401

    if not user_id:
        return jsonify({'error': 'User tidak ditemukan'}), 404

    try:
        jurnal_ref = db.collection('users').document(user_id).collection('jurnal').order_by('tanggal_input', direction=firestore.Query.DESCENDING).limit(7).stream()

        labels, durasi_data, kualitas_data = [], [], []
        for entri in jurnal_ref:
            data = entri.to_dict()
            tanggal = data.get('tanggal_input')
            if tanggal:
                labels.append(tanggal.strftime('%d/%m'))
            else:
                labels.append('N/A')
 
            durasi_data.append(data.get('durasi_tidur', 0))
            kualitas_data.append(data.get('kualitas_tidur', 0))

        labels.reverse()
        durasi_data.reverse()
        kualitas_data.reverse()

        return jsonify({
            'labels': labels,
            'durasiData': durasi_data,
            'kualitasData': kualitas_data
        })
    except Exception as e:
        print(f"Error mengambil statistik jurnal: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/profil')
def profil_page():
    return render_template('profil.html', active_page='profil')

@app.route('/play/<audio_id>')
def play_page(audio_id):
    if not db:
        return "Gagal terhubung ke database.", 500
    try:
        audio_ref = db.collection('audios').document(audio_id).get()
        if audio_ref.exists:
             # 1. Ambil data audio ke dalam variabel
            audio_data = audio_ref.to_dict()
            # 2. Modifikasi variabel audio_data (misalnya menambahkan 'description')
            audio_data['description'] = audio_data.get('description', 'Tidak ada deskripsi.')
            # 3. Kirim variabel audio_data yang sudah dimodifikasi ke template
            return render_template('play_audio.html', audio=audio_data, audio_id=audio_id)
        else:
            return "Audio tidak ditemukan", 404
    except Exception as e:
        return f"Terjadi kesalahan: {e}", 500

# --- Rute Halaman Admin ---
@app.route('/admin/login')
def admin_login_page():
    return render_template('admin_login.html')

@app.route('/admin/dashboard')
def admin_dashboard():
    if not db: return "Gagal terhubung ke database.", 500
    audios_list = []
    try:
        audios_ref = db.collection('audios').stream()
        for audio in audios_ref:
            audio_data = audio.to_dict()
            audio_data['id'] = audio.id
            audios_list.append(audio_data)
    except Exception as e:
        print(f"Error saat mengambil data audio untuk admin: {e}")
    return render_template('admin_dashboard.html', audios=audios_list)

# 6. MENJALANKAN APLIKASI
# =========================================================
if __name__ == '__main__':
    app.run(debug=True)