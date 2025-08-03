// Fungsi untuk halaman Jurnal
function initializeJurnalPage() {
  console.log("✅ Fungsi Jurnal diinisialisasi.");
  const auth = window.auth;
  const db = window.db;

  const submitButton = document.getElementById("submit-jurnal-btn");
  // Pastikan ID submit-jurnal-btn sesuai dengan HTML Anda yang terbaru
  if (!submitButton) {
    console.error("Tombol Simpan Jurnal tidak ditemukan. Pastikan ID 'submit-jurnal-btn' sudah benar.");
    return;
  }

  submitButton.addEventListener("click", (e) => {
    // Menggunakan 'click' karena tag <form> dihapus
    e.preventDefault();

    const user = auth.currentUser;
    if (!user) {
      alert("Anda harus login untuk menyimpan jurnal.");
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Menyimpan...";

    // Kumpulkan data secara manual (seperti yang sudah kita bahas)
    const waktuTidurEl = document.getElementById("waktu-tidur");
    const waktuBangunEl = document.getElementById("waktu-bangun");
    const aktivitasEl = document.getElementById("aktivitas-sebelum-tidur");
    const catatanEl = document.getElementById("catatan-malam");

    const kualitasTidurRadio = document.querySelector('input[name="kualitas_tidur"]:checked');
    const suasanaHatiRadio = document.querySelector('input[name="suasana_hati"]:checked');
    const tingkatStresRadio = document.querySelector('input[name="tingkat_stres"]:checked');

    const jurnalData = {
      tanggal_input: firebase.firestore.Timestamp.fromDate(new Date()),
      waktu_tidur: waktuTidurEl ? waktuTidurEl.value : null,
      waktu_bangun: waktuBangunEl ? waktuBangunEl.value : null,
      aktivitas_sebelum_tidur: aktivitasEl ? aktivitasEl.value : null,
      tingkat_stres: tingkatStresRadio ? tingkatStresRadio.value : null,
      catatan_malam: catatanEl ? catatanEl.value : null,
      kualitas_tidur: kualitasTidurRadio ? parseInt(kualitasTidurRadio.value, 10) : 0,
      suasana_hati: suasanaHatiRadio ? suasanaHatiRadio.value : null,
    };

    // Menghitung durasi tidur dalam jam
    try {
      if (jurnalData.waktu_tidur && jurnalData.waktu_bangun) {
        const [jamTidur, menitTidur] = jurnalData.waktu_tidur.split(":").map(Number);
        const [jamBangun, menitBangun] = jurnalData.waktu_bangun.split(":").map(Number);
        let durasiMenit = jamBangun * 60 + menitBangun - (jamTidur * 60 + menitTidur);
        if (durasiMenit < 0) {
          durasiMenit += 24 * 60;
        }
        jurnalData.durasi_tidur = parseFloat((durasiMenit / 60).toFixed(2));
      } else {
        jurnalData.durasi_tidur = 0;
      }
    } catch (error) {
      jurnalData.durasi_tidur = 0;
      console.warn("Gagal menghitung durasi tidur:", error);
    }

    // Simpan data ke subkoleksi 'jurnal' milik pengguna
    db.collection("users")
      .doc(user.uid)
      .collection("jurnal")
      .add(jurnalData)
      .then(() => {
        alert("Jurnal berhasil disimpan!");
        if (typeof loadContent === "function") {
          loadContent("profil");
        } else {
          window.location.href = "/profil";
        }
      })
      .catch((error) => {
        console.error("Gagal menyimpan jurnal: ", error);
        alert("Terjadi kesalahan saat menyimpan jurnal.");
        submitButton.disabled = false;
        submitButton.textContent = "Simpan Jurnal";
      });
  });
}

// Fungsi untuk halaman tes PSQI
function initializeTesPsqiPage() {
  console.log("✅ Fungsi Tes PSQI diinisialisasi.");
  const auth = window.auth;
  const db = window.db;

  const psqiForm = document.getElementById("psqi-form");

  if (psqiForm) {
    psqiForm.addEventListener("submit", (e) => {
      e.preventDefault();

      const user = auth.currentUser;
      if (!user) {
        alert("Sesi tidak ditemukan. Silakan login kembali.");
        window.location.href = "/login";
        return;
      }

      const submitButton = psqiForm.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      submitButton.textContent = "Menganalisis...";

      const formData = new FormData(psqiForm);
      const answers = {};
      const gangguan = {};

      for (let [key, value] of formData.entries()) {
        if (key.startsWith("gangguan[")) {
          const newKey = key.substring(9, key.length - 1);
          gangguan[newKey] = value;
        } else {
          const inputElement = psqiForm.querySelector(`[name="${key}"]`);
          if (inputElement && inputElement.type === "number") {
            answers[key] = parseFloat(value);
          } else if (inputElement && inputElement.type === "time") {
            // Pastikan time juga disimpan
            answers[key] = value;
          } else {
            answers[key] = value;
          }
        }
      }
      answers["gangguan"] = gangguan;

      const payload = {
        userId: user.uid,
        answers: answers, // Mengirim semua jawaban, termasuk yang relevan untuk analisis insight
      };

      fetch("/api/predict/psqi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then((response) => {
          if (!response.ok) {
            return response.text().then((text) => {
              throw new Error(`HTTP error! Status: ${response.status} - ${response.statusText}. Response: ${text}`);
            });
          }
          return response.json();
        })
        .then((data) => {
          if (data.error) {
            throw new Error(data.error);
          }

          // Ambil elemen-elemen modal
          const resultModal = document.getElementById("result-modal");
          const resultEmoji = document.getElementById("result-emoji");
          const resultText = document.getElementById("result-text");
          const resultInsight = document.getElementById("result-insight");
          const resultRecommendedTagsContainer = document.getElementById("result-recommended-tags");

          const modalContent = resultModal.querySelector(".transform");

          // Elemen tombol di modal
          const modalViewProfileBtn = document.getElementById("modal-view-profile-btn");
          const modalViewRecommendationsBtn = document.getElementById("modal-view-recommendations-btn");

          // Isi konten modal
          // Gunakan data.psqi_score yang dikirim dari backend
          resultText.textContent = `${data.sleep_quality} (Skor PSQI: ${data.psqi_score})`;
          if (data.sleep_quality.toLowerCase() === "baik") {
            resultEmoji.textContent = "😊";
          } else {
            resultEmoji.textContent = "😕";
          }

          // Tampilkan pesan insight
          if (resultInsight) resultInsight.textContent = data.insight_message || "";

          // Tampilkan tag rekomendasi di modal
          const recommendedTags = data.recommended_tags;
          if (resultRecommendedTagsContainer && recommendedTags && recommendedTags.length > 0) {
            resultRecommendedTagsContainer.innerHTML = `<strong>Rekomendasi untuk Anda:</strong> ${recommendedTags
              .map((tag) => `<span class="inline-block bg-sage/20 text-mint text-xs px-2 py-1 rounded-full mr-1 mt-1">${tag}</span>`)
              .join("")}`;
            // Tampilkan tombol rekomendasi dan sembunyikan tombol profil
            if (modalViewRecommendationsBtn) modalViewRecommendationsBtn.classList.remove("hidden");
            if (modalViewProfileBtn) modalViewProfileBtn.classList.add("hidden");
          } else if (resultRecommendedTagsContainer) {
            resultRecommendedTagsContainer.innerHTML = "<p class='text-xs text-gray-400 mt-2'>Tidak ada rekomendasi spesifik saat ini.</p>";
            // Pastikan tombol rekomendasi tersembunyi jika tidak ada tags
            if (modalViewRecommendationsBtn) modalViewRecommendationsBtn.classList.add("hidden");
            if (modalViewProfileBtn) modalViewProfileBtn.classList.remove("hidden"); // Pastikan tombol profil terlihat
          }

          // Tampilkan modal dengan animasi
          resultModal.style.display = "flex";
          setTimeout(() => {
            modalContent.classList.add("visible");
          }, 50);

          // --- Logika untuk tombol "Lihat Rekomendasi Khusus" ---
          if (modalViewRecommendationsBtn && recommendedTags && recommendedTags.length > 0) {
            // Gunakan onclick untuk mencegah duplikasi listener jika initializeTesPsqiPage() terpanggil ulang
            modalViewRecommendationsBtn.onclick = () => {
              // Panggil loadContent ke halaman baru yang menampilkan rekomendasi khusus
              // Kita akan menggunakan URL /recommendations dan mengirim tags via history.state
              history.pushState({ page: "personal_recommendations", tags: recommendedTags }, "", "/recommendations");
              resultModal.style.display = "none"; // Sembunyikan modal
              window.loadContent("personal_recommendations", false); // Panggil loadContent tanpa push baru
            };
          }
        })
        .catch((error) => {
          console.error("Error saat memproses tes PSQI:", error);
          alert("Terjadi kesalahan saat memproses tes Anda: " + error.message); // Tampilkan pesan error
          submitButton.disabled = false;
          submitButton.textContent = "Lihat Hasil";
        });
    });
  } // Akhir if (psqiForm)
}

// Fungsi untuk halaman Profil
function initializeProfilPage() {
  console.log("✅ Fungsi Profil diinisialisasi.");
  const auth = window.auth;
  const db = window.db;
  const user = auth.currentUser; // Ambil user di awal fungsi

  if (!user) {
    console.warn("initializeProfilPage dipanggil tanpa pengguna login.");
    return;
  }

  const userRef = db.collection("users").doc(user.uid);

  // 1. Mengisi Nama dan Email
  userRef
    .get()
    .then((doc) => {
      if (doc.exists) {
        const nameEl = document.getElementById("profile-name");
        const emailEl = document.getElementById("profile-email");
        if (nameEl) nameEl.textContent = doc.data().name || "Belum diatur";
        if (emailEl) emailEl.textContent = user.email;
      }
    })
    .catch((error) => {
      console.error("Error mengambil info profil:", error);
    });

  // 2. Mengisi Riwayat Tes PSQI
  const historyContainer = document.getElementById("psqi-history-container");
  console.log("DEBUG PSQI: historyContainer ditemukan?", !!historyContainer);

  // Kita akan membaca langsung dari dokumen user, bukan subkoleksi
  userRef
    .get() // Mengambil dokumen user itu sendiri
    .then((doc) => {
      console.log("DEBUG PSQI: Dokumen user diterima.");
      if (!historyContainer) return; // Pastikan container ada

      // Cek apakah field psqiResult dan psqiTestDate ada di dokumen user
      if (doc.exists && doc.data().psqiResult && doc.data().psqiTestDate) {
        const data = doc.data();
        console.log("DEBUG PSQI: Data PSQI ditemukan di field user:", data.psqiResult);

        let date = "Tanggal tidak tersedia";
        // Pastikan psqiTestDate adalah Timestamp sebelum memanggil toDate()
        if (data.psqiTestDate && typeof data.psqiTestDate.toDate === "function") {
          date = data.psqiTestDate.toDate().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
        } else {
          console.warn("DEBUG PSQI: psqiTestDate bukan Firebase Timestamp atau hilang, menampilkan nilai mentah:", data.psqiTestDate);
          date = data.psqiTestDate; // Tampilkan nilai mentah jika bukan Timestamp
        }

        const resultClass = data.psqiResult === "Baik" ? "text-green-400" : "text-red-400";

        historyContainer.innerHTML = ""; // Kosongkan container
        historyContainer.innerHTML += `
                <div class="flex justify-between items-center p-3 bg-forest rounded-md">
                    <span>${date}</span>
                    <span class="font-bold ${resultClass}">${data.psqiResult}</span>
                </div>
            `;
      } else {
        console.log("DEBUG PSQI: Data PSQI (psqiResult/psqiTestDate) tidak ditemukan langsung di field user.");
        historyContainer.innerHTML = '<p class="text-gray-400">Belum ada riwayat tes.</p>';
      }
    })
    .catch((error) => {
      console.error("Error mengambil riwayat PSQI (dari catch):", error);
    });
  // 3. Mengisi Diagram Statistik
  user.getIdToken().then((idToken) => {
    fetch("/api/jurnal/stats", { headers: { Authorization: "Bearer " + idToken } })
      .then((response) => response.json())
      .then((stats) => {
        if (stats.error) {
          throw new Error(stats.error);
        }
        const ctx = document.getElementById("sleepChart");
        if (ctx) {
          new Chart(ctx.getContext("2d"), {
            type: "line",
            data: {
              labels: stats.labels,
              datasets: [
                { label: "Durasi Tidur (Jam)", data: stats.durasiData, borderColor: "rgba(9, 10, 73, 1)", tension: 0.8 },
                { label: "Kualitas Tidur (1-5)", data: stats.kualitasData, borderColor: "rgba(245, 0, 0, 1)", tension: 0.8 },
              ],
            },
            options: {
              responsive: true, // Pastikan grafik responsif
              maintainAspectRatio: false, // Penting jika Anda mengontrol ukuran canvas dengan CSS
              scales: {
                x: {
                  // Konfigurasi untuk sumbu X
                  title: {
                    display: true,
                    text: "Tanggal", // Judul Sumbu X
                    color: "#012e0fff", // Warna teks (contoh: mint)
                    font: {
                      size: 14,
                      weight: "bold",
                    },
                  },
                  ticks: {
                    // Gaya teks label di sumbu X
                    color: "#012e0fff", // Warna teks label (contoh: mint)
                    font: {
                      size: 12,
                    },
                    autoSkip: false, // Penting: Mencegah Chart.js melompati label secara otomatis
                    maxTicksLimit: stats.labels.length, // Menampilkan semua label yang disediakan di array stats.labels
                    // Jika label bertumpuk, Anda bisa rotasi labelnya:
                    // maxRotation: 45, // Rotasi maksimal 45 derajat
                    // minRotation: 0   // Rotasi minimal 0 derajat (jika tidak bertumpuk)
                  },
                  grid: {
                    // Gaya grid sumbu X
                    color: "rgba(1, 56, 19, 0.1)", // Garis grid samar
                  },
                },
                y: {
                  // Konfigurasi untuk sumbu Y
                  beginAtZero: true,
                  min: 0,
                  Max: 10,
                  title: {
                    display: true,
                    text: "Nilai", // Judul Sumbu Y (sesuaikan Durasi/Kualitas)
                    color: "#012e0fff",
                    font: {
                      size: 12,
                      weight: "bold",
                    },
                  },
                  ticks: {
                    // Gaya teks label di sumbu Y
                    color: "#012e0fff",
                    font: {
                      size: 14,
                    },
                    stepSize: 1,
                  },
                  grid: {
                    // Gaya grid sumbu Y
                    color: "rgba(1, 56, 19, 0.1)", // Garis grid samar
                  },
                },
              },
              plugins: {
                // Untuk mengubah warna legend
                legend: {
                  labels: {
                    color: "#012e0fff", // Warna teks legend (contoh: mint)
                  },
                },
              },
            },
          });
        }
      })
      .catch((err) => {
        console.error("Gagal memuat statistik:", err);
        const chartArea = document.getElementById("sleepChart")?.parentElement;
        if (chartArea) chartArea.innerHTML = "<p class='text-dark-forest'>Data jurnal tidak cukup.</p>";
      });
  });

  // Logika Ubah Password
  const changePassBtn = document.getElementById("change-password-btn");
  if (changePassBtn) {
    changePassBtn.addEventListener("click", () => {
      const email = user.email;
      if (confirm(`Kirim email reset password ke ${email}?`)) {
        firebase
          .auth()
          .sendPasswordResetEmail(email)
          .then(() => {
            alert("Email untuk reset password telah berhasil dikirim. Silakan cek inbox Anda.");
          })
          .catch((error) => {
            console.error("Gagal mengirim email reset:", error);
            alert("Gagal mengirim email reset: " + error.message);
          });
      }
    });
  }
}

// play_audio.js

// Hapus bagian document.addEventListener("DOMContentLoaded") ini
// Kita akan panggil initializePlayerPage dari auth.js setelah status login terdeteksi

function initializePlayerPage() {
  console.log("✅ Fungsi initializePlayerPage dijalankan.");

  const auth = window.auth;
  const db = window.db;

  const user = auth.currentUser;

  const backBtn = document.getElementById("back-btn");
  const favoriteBtn = document.getElementById("favorite-btn");
  const favoriteIcon = document.getElementById("favorite-icon");
  const audioPlayer = document.getElementById("audio-player");
  const timerBtn = document.getElementById("timer-btn");
  const timerMenu = document.getElementById("timer-menu");
  const timerOptions = document.querySelectorAll(".timer-option");
  let sleepTimer = null;

  // --- Ambil audioId dari URL (ini krusial untuk rekomendasi) ---
  const currentUrl = window.location.pathname;
  const audioId = currentUrl.split("/").pop(); // Mengambil ID dari URL: /play/AUDIO_ID -> AUDIO_ID
  console.log("Audio ID yang sedang dimainkan:", audioId);

  // --- 1. LOGIKA TOMBOL KEMBALI ---
  if (backBtn) {
    backBtn.addEventListener("click", () => {
      history.back();
    });
  }

  // --- 2. LOGIKA FAVORIT ---
  // Logika ini hanya akan berjalan jika ada pengguna yang login (user !== null)
  if (favoriteBtn) {
    // Cek apakah tombolnya ada
    if (user) {
      // Baru cek apakah user ada
      const audioId = favoriteBtn.dataset.audioId;
      const favRef = db.collection("users").doc(user.uid).collection("favorites").doc(audioId);

      // Perbarui UI tombol favorit berdasarkan status favorit
      favRef
        .get()
        .then((doc) => {
          if (doc.exists) {
            favoriteIcon.classList.add("fill-current", "text-red-500");
          } else {
            favoriteIcon.classList.remove("fill-current", "text-red-500");
          }
        })
        .catch((error) => {
          console.error("Error checking favorite status:", error);
        });

      // Event listener untuk tombol favorit
      favoriteBtn.addEventListener("click", () => {
        favRef
          .get()
          .then((doc) => {
            if (doc.exists) {
              favRef
                .delete()
                .then(() => {
                  favoriteIcon.classList.remove("fill-current", "text-red-500");
                  console.log("Audio dihapus dari favorit.");
                })
                .catch((error) => console.error("Error menghapus favorit:", error));
            } else {
              favRef
                .set({
                  audioId: audioId,
                  favoritedAt: firebase.firestore.FieldValue.serverTimestamp(),
                })
                .then(() => {
                  favoriteIcon.classList.add("fill-current", "text-red-500");
                  console.log("Audio ditambahkan ke favorit.");
                })
                .catch((error) => console.error("Error menambahkan favorit:", error));
            }
          })
          .catch((error) => console.error("Error get favorite doc:", error));
      });
    } else {
      console.warn("Tombol favorit tidak berfungsi karena pengguna belum login. Menyembunyikan tombol.");
      favoriteBtn.style.display = "none"; // Sembunyikan tombol jika tidak ada user
    }
  }

  // --- 3. LOGIKA SLEEP TIMER ---
  if (timerBtn && timerMenu && audioPlayer) {
    timerBtn.addEventListener("click", () => {
      timerMenu.classList.toggle("hidden");
    });

    timerOptions.forEach((option) => {
      option.addEventListener("click", () => {
        const minutes = parseInt(option.dataset.minutes, 10);
        timerMenu.classList.add("hidden");

        if (sleepTimer) {
          clearTimeout(sleepTimer);
          timerBtn.classList.remove("text-sage");
        }

        if (minutes > 0) {
          sleepTimer = setTimeout(() => {
            audioPlayer.pause();
            timerBtn.classList.remove("text-sage");
            alert("Waktu tidur selesai. Semoga tidurmu nyenyak!");
          }, minutes * 60 * 1000);
          timerBtn.classList.add("text-sage");
        }
      });
    });
    // --- 4. LOGIKA REKOMENDASI CBF (INI BAGIAN BARUNYA) ---
    const recommendedAudiosContainer = document.getElementById("recommended-audios-container");
    const noRecommendationsMessage = document.getElementById("no-recommendations-message");

    // Hanya coba ambil rekomendasi jika container ada, audioId ada, dan user login
    if (recommendedAudiosContainer && audioId && user) {
      user
        .getIdToken()
        .then((idToken) => {
          fetch(`/api/recommend/${audioId}`, {
            // Panggil endpoint Flask Anda
            headers: {
              Authorization: "Bearer " + idToken,
            },
          })
            .then((response) => {
              if (!response.ok) {
                throw new Error(`HTTP error! Status: ${response.status} - ${response.statusText}`);
              }
              return response.json();
            })
            .then((recommendations) => {
              recommendedAudiosContainer.innerHTML = ""; // Kosongkan "Memuat rekomendasi..."

              if (recommendations && recommendations.length > 0) {
                noRecommendationsMessage.classList.add("hidden"); // Sembunyikan pesan tidak ada rekomendasi
                recommendations.forEach((recAudio) => {
                  const audioCard = `
                            <a href="/play/${recAudio.id}" class="audio-card bg-gray-800/50 rounded-lg overflow-hidden group text-left w-full block">
                                <div class="relative">
                                    <img src="${recAudio.imageUrl}" alt="${recAudio.title}" class="w-full h-32 object-cover" />
                                </div>
                                <div class="p-4">
                                    <h4 class="font-bold truncate">${recAudio.title}</h4>
                                    <p class="text-sm text-gray-400">${recAudio.creator || "N/A"}</p>
                                    <p class="text-xs text-gray-500">Kemiripan: ${(recAudio.score * 100).toFixed(1)}%</p>
                                </div>
                            </a>
                        `;
                  recommendedAudiosContainer.innerHTML += audioCard;
                });

                // Tambahkan event listener ke kartu rekomendasi baru agar bisa di-load via SPA jika diinginkan
                recommendedAudiosContainer.querySelectorAll("a.audio-card").forEach((link) => {
                  link.addEventListener("click", (e) => {
                    e.preventDefault(); // Mencegah reload penuh
                    const newAudioPath = link.getAttribute("href"); // e.g., /play/audio_id_baru
                    // Mengganti konten utama tanpa reload penuh
                    // Ini akan memicu loadContent di main.js dengan path baru
                    // loadContent akan mengenali path /play/X dan memanggil initializePlayerPage lagi
                    window.history.pushState(null, "", newAudioPath); // Update URL di browser
                    // Re-initiate player page content based on new URL
                    const newAudioIdForInit = newAudioPath.split("/").pop();
                    // Karena initializePlayerPage sudah mengambil ID dari URL, cukup panggil ulang saja
                    // Atau bisa juga membuat fungsi wrapper khusus untuk mengganti audio
                    // Untuk kesederhanaan, kita bisa minta browser reload jika navigasi di dalam player
                    // Namun, jika ingin SPA full, ini perlu update semua elemen player
                    window.location.reload(); // Untuk saat ini, reload halaman untuk kesederhanaan
                    // Atau, jika Anda ingin SPA tanpa reload, Anda perlu merancang ulang
                    // fungsi initializePlayerPage agar bisa menerima audioId sebagai parameter
                    // dan memperbarui semua elemen DOM secara dinamis. Untuk deadline, reload lebih mudah.
                  });
                });
              } else {
                noRecommendationsMessage.classList.remove("hidden"); // Tampilkan pesan tidak ada rekomendasi
              }
            })
            .catch((error) => {
              console.error("Gagal memuat rekomendasi:", error);
              recommendedAudiosContainer.innerHTML = '<p class="text-red-400 text-center col-span-full">Gagal memuat rekomendasi.</p>';
              noRecommendationsMessage.classList.remove("hidden");
            });
        })
        .catch((tokenError) => {
          console.error("Gagal mendapatkan ID token untuk rekomendasi:", tokenError);
          recommendedAudiosContainer.innerHTML = '<p class="text-red-400 text-center col-span-full">Gagal memuat rekomendasi (autentikasi bermasalah).</p>';
          noRecommendationsMessage.classList.remove("hidden");
        });
    } else {
      if (recommendedAudiosContainer) {
        // Periksa alasan kenapa tidak dimuat
        if (!audioId) console.warn("Tidak dapat memuat rekomendasi: Audio ID tidak ditemukan di URL.");
        if (!user) console.warn("Tidak dapat memuat rekomendasi: Pengguna tidak login.");
        recommendedAudiosContainer.innerHTML = '<p class="text-gray-400 text-center col-span-full">Rekomendasi tidak tersedia tanpa audio ID atau login.</p>';
      }
      if (noRecommendationsMessage) noRecommendationsMessage.classList.remove("hidden"); // Selalu pastikan pesan default terlihat jika tidak ada rekomendasi
    }
  }
}

// --- FUNGSI BARU: initializeBerandaPage() ---
function initializeBerandaPage() {
  console.log("✅ Fungsi Beranda diinisialisasi.");
  const auth = window.auth;
  const db = window.db;

  const greetingSpan = document.getElementById("user-greeting-name");

  // Hanya jalankan jika elemen sapaan ada di halaman yang sedang dimuat
  if (greetingSpan) {
    // Karena fungsi ini dipanggil setelah loadContent, user harusnya sudah login
    const user = auth.currentUser;
    if (user) {
      const userRef = db.collection("users").doc(user.uid);
      userRef
        .get()
        .then((doc) => {
          if (doc.exists && doc.data().name) {
            greetingSpan.textContent = doc.data().name;
          } else {
            greetingSpan.textContent = user.email; // Fallback ke email
          }
        })
        .catch((error) => {
          console.error("Error mengambil nama pengguna untuk sapaan:", error);
          greetingSpan.textContent = "Pengguna!"; // Fallback jika error
        });
    } else {
      greetingSpan.textContent = "Tamu!"; // Jika user tidak terdeteksi (meski seharusnya di loadContent sudah dicek)
    }
  }
  // ... Anda mungkin juga ingin memindahkan logika rekomendasi acak/populer di sini jika itu juga bagian dari Beranda
  // ... atau pastikan itu ditangani di Flask oleh get_beranda_data
  // Inisialisasi Swiper untuk bagian Rekomendasi AI Untukmu
  const swiperRecAI = document.querySelector(".swiper-container-beranda-rekomendasi");
  if (swiperRecAI) {
    new Swiper(swiperRecAI, {
      slidesPerView: 2,
      spaceBetween: 16,
      navigation: { nextEl: ".swiper-button-next-beranda-rekomendasi", prevEl: ".swiper-button-prev-beranda-rekomendasi" },
      breakpoints: {
        640: { slidesPerView: 3, spaceBetween: 20 },
        768: { slidesPerView: 4, spaceBetween: 20 },
        1024: { slidesPerView: 5, spaceBetween: 24 },
        1280: { slidesPerView: 6, spaceBetween: 24 },
      },
    });
  }

  // Inisialisasi Swiper untuk bagian Populer di SleepEaseZ
  const swiperPopuler = document.querySelector(".swiper-container-beranda-populer");
  if (swiperPopuler) {
    new Swiper(swiperPopuler, {
      slidesPerView: 2,
      spaceBetween: 16,
      navigation: { nextEl: ".swiper-button-next-beranda-populer", prevEl: ".swiper-button-prev-beranda-populer" },
      breakpoints: {
        640: { slidesPerView: 3, spaceBetween: 20 },
        768: { slidesPerView: 4, spaceBetween: 20 },
        1024: { slidesPerView: 5, spaceBetween: 24 },
        1280: { slidesPerView: 6, spaceBetween: 24 },
      },
    });
  }

  // Inisialisasi Swiper untuk bagian Favorit Anda
  const swiperFavorit = document.querySelector(".swiper-container-beranda-favorit");
  if (swiperFavorit) {
    new Swiper(swiperFavorit, {
      slidesPerView: 2,
      spaceBetween: 16,
      navigation: { nextEl: ".swiper-button-next-beranda-favorit", prevEl: ".swiper-button-prev-beranda-favorit" },
      breakpoints: {
        640: { slidesPerView: 3, spaceBetween: 20 },
        768: { slidesPerView: 4, spaceBetween: 20 },
        1024: { slidesPerView: 5, spaceBetween: 24 },
        1280: { slidesPerView: 6, spaceBetween: 24 },
      },
    });
  }
}

function initializeCategoryPage() {
  console.log("✅ Fungsi Category Page diinisialisasi.");
  const backButton = document.getElementById("back-to-perpustakaan-btn");

  // DEBUGGING: Tambahkan log ini
  console.log("DEBUG Category Page: Tombol kembali ditemukan?", !!backButton); // Harusnya 'true'

  if (backButton) {
    // DEBUGGING: Tambahkan log ini
    console.log("DEBUG Category Page: Memasang event listener untuk tombol kembali.");

    // PENTING: Gunakan fungsi handler bernama agar bisa di-removeEventListener
    // Ini mencegah listener duplikat jika fungsi terpanggil berkali-kali
    backButton.removeEventListener("click", handleBackButtonCategoryClick);
    backButton.addEventListener("click", handleBackButtonCategoryClick);
  }

  // Definisi fungsi handler click
  function handleBackButtonCategoryClick() {
    console.log("DEBUG Category Page: Tombol kembali diklik."); // Pastikan ini muncul saat diklik
    history.back(); // Kembali ke halaman sebelumnya di histori browser
  }
}

function attachEventListenersToDynamicContent() {
  console.log("DEBUG: Memasang kembali event listener untuk konten dinamis.");

  // Event listeners untuk Link Navigasi SPA (seperti 'Lihat Semua' di Perpustakaan)
  // Gunakan querySelectorAll di sini untuk menemukan semua link
  document.querySelectorAll(".load-content-link").forEach((link) => {
    // Penting: Hapus listener lama jika sudah ada untuk menghindari duplikasi
    link.removeEventListener("click", handleLoadContentLinkClick);
    link.addEventListener("click", handleLoadContentLinkClick);
  });

  // Definisi fungsi handler agar bisa di-removeEventListener
  function handleLoadContentLinkClick(e) {
    e.preventDefault();
    const page = e.currentTarget.dataset.page; // Gunakan e.currentTarget untuk memastikan elemen yang benar
    console.log("DEBUG: load-content-link diklik. Page:", page);
    window.loadContent(page, true);
  }
}

document.addEventListener("DOMContentLoaded", function () {
  // --- KODE NAVBAR SCROLL ---
  const navbar = document.getElementById("navbar");
  const hamburgerBtn = document.getElementById("hamburger-btn");
  const navMenu = document.getElementById("nav-menu");
  if (navbar) {
    function handleScroll() {
      if (window.scrollY > 50) {
        navbar.classList.add("scrolled");
      } else {
        navbar.classList.remove("scrolled");
      }
    }
    window.addEventListener("scroll", handleScroll);
  }

  // --- LOGIKA HAMBURGER MENU ---
  if (hamburgerBtn && navMenu) {
    hamburgerBtn.addEventListener("click", () => {
      navMenu.classList.toggle("hidden");
    });
  }

  // --- KODE MODAL (VERSI FINAL) ---
  const authModal = document.getElementById("auth-modal");
  const registerModal = document.getElementById("register-modal");

  const openLoginModal = () => {
    if (registerModal) registerModal.style.display = "none";
    if (authModal) authModal.style.display = "flex";
  };

  const openRegisterModal = () => {
    if (authModal) authModal.style.display = "none";
    if (registerModal) registerModal.style.display = "flex";
  };

  const closeModal = () => {
    if (authModal) authModal.style.display = "none";
    if (registerModal) registerModal.style.display = "none";
  };

  //      LOGIKA UNTUK MENANGANI NAVIGASI BACK/FORWARD BROWSER (popstate)
  // ============================================
  window.addEventListener("popstate", (event) => {
    console.log("DEBUG: popstate event terpicu. Event state:", event.state);

    // Ambil path saat ini dari URL
    const currentPath = window.location.pathname;
    let pageToLoad;

    // Tentukan 'page' berdasarkan path saat ini
    if (currentPath === "/dashboard" || currentPath === "/") {
      pageToLoad = "beranda";
    } else if (currentPath.startsWith("/category/")) {
      // Jika path adalah /category/Musik, pageToLoad akan menjadi "category/Musik"
      pageToLoad = currentPath.substring(1); // Menghapus '/' di awal
    } else if (currentPath.startsWith("/play/")) {
      // Jika path adalah /play/AUDIO_ID, pageToLoad akan menjadi "play/AUDIO_ID"
      pageToLoad = currentPath.substring(1);
    }
    // Tambahkan kondisi lain jika ada halaman SPA lain yang perlu ditangani

    if (pageToLoad) {
      console.log("DEBUG: popstate akan memuat halaman:", pageToLoad);
      window.loadContent(pageToLoad, false);
    } else {
      // Jika tidak ada pageToLoad yang cocok, mungkin default ke dashboard atau home
      console.warn("DEBUG: popstate ke URL yang tidak dikenali:", currentPath);
      // window.loadContent('beranda'); // Opsional: redirect ke beranda jika URL tidak dikenal SPA
    }
  });

  // Event Listeners untuk Tombol & Latar Belakang
  document.querySelectorAll(".open-login-modal").forEach((btn) => btn.addEventListener("click", openLoginModal));
  document.getElementById("close-modal-btn")?.addEventListener("click", closeModal);
  document.getElementById("modal-backdrop")?.addEventListener("click", closeModal);
  document.getElementById("close-register-modal-btn")?.addEventListener("click", closeModal);
  document.getElementById("register-modal-backdrop")?.addEventListener("click", closeModal);

  // Event Listeners untuk link "switch" antar modal
  document.querySelector(".open-register-modal-from-login")?.addEventListener("click", openRegisterModal);
  document.querySelector(".open-login-modal-from-register")?.addEventListener("click", openLoginModal);

  // KODE AUDIO PLAYER SUDAH DIHAPUS DARI SINI

  // ============================================
  //       LOGIKA UNTUK SIDEBAR COLLAPSIBLE
  // ============================================
  const sidebar = document.getElementById("sidebar");
  const sidebarToggle = document.getElementById("sidebar-toggle");
  const sidebarTexts = document.querySelectorAll(".sidebar-text");

  const toggleSidebar = () => {
    if (!sidebar) return;
    sidebar.classList.toggle("w-64");
    sidebar.classList.toggle("w-20");

    sidebarTexts.forEach((text) => {
      text.classList.toggle("opacity-0");
      text.classList.toggle("hidden");
    });

    localStorage.setItem("sidebarCollapsed", sidebar.classList.contains("w-20"));
  };

  if (localStorage.getItem("sidebarCollapsed") === "true") {
    // Timeout kecil untuk memastikan transisi berjalan mulus saat load
    setTimeout(toggleSidebar, 10);
  }

  if (sidebarToggle) {
    sidebarToggle.addEventListener("click", toggleSidebar);
  }

  // ============================================
  //         LOGIKA NAVIGASI SPA (AJAX)
  // ============================================
  const mainContent = document.getElementById("main-content");
  const navLinks = document.querySelectorAll(".nav-link");

  const setActiveLink = (page) => {
    navLinks.forEach((link) => {
      link.classList.remove("bg-sage/20", "text-mint", "font-bold");
      if (link.dataset.page === page) {
        link.classList.add("bg-sage/20", "text-mint", "font-bold");
      }
    });
  };

  window.loadContent = (page, pushToHistory = true) => {
    // Pastikan 'pushToHistory = true' ada di sini
    console.log("DEBUG loadContent: Memuat halaman:", page, "Push to history:", pushToHistory);
    if (!mainContent) return;
    mainContent.innerHTML = '<p class="text-center text-gray-400">Memuat...</p>';

    const user = firebase.auth().currentUser;
    if (!user) {
      console.log("Pengguna tidak login. Membatalkan loadContent.");
      return;
    }

    user.getIdToken().then((idToken) => {
      let fetchApiUrl; // URL yang akan digunakan oleh fetch() untuk API backend
      let newBrowserHistoryUrl; // URL yang akan ditampilkan di address bar browser

      // --- BAGIAN 1: PEMBANGUNAN fetchApiUrl dan newBrowserHistoryUrl ---
      // PASTIKAN SEMUA KONDISI INI SEJAJAR DAN TIDAK ADA YANG BERSARANG DI SINI
      if (page === "beranda") {
        fetchApiUrl = `/api/content/dashboard`;
        newBrowserHistoryUrl = "/dashboard";
      } else if (page.startsWith("category/")) {
        fetchApiUrl = `/api/content/${page}`; // e.g., /api/content/category/Musik
        newBrowserHistoryUrl = `/${page}`; // e.g., /category/Musik
      } else if (page === "personal_recommendations") {
        fetchApiUrl = `/api/content/personal_recommendations_page`; // Endpoint GET untuk partial HTML
        newBrowserHistoryUrl = `/recommendations`;
      } else if (page === "tes_psqi") {
        fetchApiUrl = `/api/content/tes_psqi`; // Sesuai dengan route API /api/content/tes_psqi
        newBrowserHistoryUrl = `/${page}`; // Misalnya /tes_psqi
      } else {
        // Untuk halaman lain seperti profil, jurnal, perpustakaan, play
        fetchApiUrl = `/api/content/${page}`;
        newBrowserHistoryUrl = `/${page}`;
      }
      console.log("DEBUG loadContent: fetchApiUrl:", fetchApiUrl); // Log fetch URL
      console.log("DEBUG loadContent: newBrowserHistoryUrl:", newBrowserHistoryUrl); // Log browser URL

      // --- BAGIAN 2: MELAKUKAN FETCH DAN MEMPERBARUI DOM ---
      fetch(fetchApiUrl, {
        headers: { Authorization: "Bearer " + idToken },
      })
        .then((response) => {
          if (!response.ok) {
            return response.text().then((text) => {
              throw new Error(`HTTP error! Status: ${response.status} - ${response.statusText}. Response: ${text}`);
            });
          }
          return response.text();
        })
        .then((html) => {
          mainContent.innerHTML = html;

          // --- HANYA PANGGIL history.pushState() JIKA pushToHistory adalah TRUE ---
          if (pushToHistory) {
            history.pushState({ page: page }, "", newBrowserHistoryUrl);
            console.log("DEBUG loadContent: history.pushState dipanggil untuk:", newBrowserHistoryUrl);
          } else {
            console.log("DEBUG loadContent: history.pushState TIDAK dipanggil (popstate).");
          }
          setActiveLink(page); // Panggil ini setelah HTML diganti
          attachEventListenersToDynamicContent(); // Panggil ini juga setelah HTML diganti

          // --- BAGIAN 3: PANGGIL FUNGSI INISIALISASI SPESIFIK HALAMAN ---
          // PASTIKAN SEMUA PANGGILAN INI SEJAJAR DAN TIDAK ADA YANG BERSARANG DI SINI
          if (page === "beranda") {
            initializeBerandaPage();
          } else if (page === "profil") {
            initializeProfilPage();
          } else if (page === "jurnal") {
            initializeJurnalPage();
          } else if (page === "perpustakaan") {
            // Inisialisasi Swiper di sini, setelah konten HTML dimuat
            document.querySelectorAll(".swiper-container").forEach((container, index) => {
              const swiperId = index + 1;
              new Swiper(container, {
                slidesPerView: 2,
                spaceBetween: 16,
                navigation: { nextEl: `.swiper-button-next-${swiperId}`, prevEl: `.swiper-button-prev-${swiperId}` },
                breakpoints: { 640: { slidesPerView: 3, spaceBetween: 20 }, 768: { slidesPerView: 4, spaceBetween: 20 }, 1024: { slidesPerView: 5, spaceBetween: 24 }, 1280: { slidesPerView: 6, spaceBetween: 24 } },
              });
            });
          } else if (page === "tes_psqi") {
            initializeTesPsqiPage();
          } else if (page.startsWith("category/")) {
            initializeCategoryPage();
          } else if (page === "personal_recommendations") {
            initializePersonalRecommendationsPage();
          }
          // Tambahkan kondisi untuk 'play' jika Anda ingin initializePlayerPage dipanggil dari sini
          // Misalnya:
          // else if (page.startsWith("play/")) {
          //    initializePlayerPage();
          // }
        })
        .catch((error) => {
          console.error("Gagal memuat konten halaman:", error);
          mainContent.innerHTML = `<p class="text-center text-red-500">Gagal memuat halaman <strong>/${page}</strong>. Error: ${error.message}. Silakan coba lagi.</p>`;
        });
    });
  };

  // Event listeners untuk nav links
  navLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const page = link.dataset.page;
      window.loadContent(page, true); // Panggil window.loadContent
    });
  });

  // Inisialisasi halaman awal berdasarkan URL saat ini (penting untuk refresh atau langsung akses URL)
  firebase.auth().onAuthStateChanged((user) => {
    if (user) {
      const initialPage = window.location.pathname.startsWith("/dashboard") ? "beranda" : window.location.pathname.substring(1);
      window.loadContent(initialPage, true);
    } else {
      // Jika tidak login, arahkan ke halaman utama atau login
      const protectedPages = ["/dashboard", "/onboarding", "/play", "/admin", "/profil", "/jurnal", "/perpustakaan"];
      if (protectedPages.some((page) => window.location.pathname.startsWith(page))) {
        if (window.location.pathname.includes("/admin")) {
          window.location.href = "/admin/login";
        } else {
          window.location.href = "/";
        }
      }
    }
  });
  // --- LOGIKA KONFIRMASI LOGOUT ---
  const mainLogoutButton = document.getElementById("logout-btn");
  const logoutModal = document.getElementById("logout-confirm-modal");
  const cancelLogoutBtn = document.getElementById("cancel-logout-btn");
  const confirmLogoutBtn = document.getElementById("confirm-logout-btn");

  if (mainLogoutButton && logoutModal && cancelLogoutBtn && confirmLogoutBtn) {
    // 1. Saat tombol logout utama diklik, MUNCULKAN modal
    mainLogoutButton.addEventListener("click", (e) => {
      e.preventDefault();
      logoutModal.style.display = "flex";
    });

    // 2. Saat tombol "Batal" diklik, SEMBUNYIKAN modal
    cancelLogoutBtn.addEventListener("click", () => {
      logoutModal.style.display = "none";
    });

    // 3. Saat tombol "Keluar" di modal diklik, LAKUKAN LOGOUT
    // KODE BARU YANG BENAR
    confirmLogoutBtn.addEventListener("click", () => {
      firebase
        .auth()
        .signOut()
        .then(() => {
          console.log("Logout berhasil.");
          // Cek lokasi saat ini untuk redirect yang cerdas
          if (window.location.pathname.includes("/admin")) {
            // Jika pengguna berada di area admin, kembalikan ke login admin
            window.location.href = "/admin/login";
          } else {
            // Jika pengguna biasa, kembalikan ke halaman utama
            window.location.href = "/";
          }
        })
        .catch((error) => {
          console.error("Gagal melakukan logout:", error);
        });
    });
  }
});
