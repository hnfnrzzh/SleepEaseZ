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
