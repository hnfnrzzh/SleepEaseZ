// auth.js
document.addEventListener("DOMContentLoaded", function () {
  const firebaseConfig = {
    apiKey: "AIzaSyBEMzsr_FSMiqkCWGbJNltL-qmJlZ6Daas",
    authDomain: "my-skripsi-5bd2a.firebaseapp.com",
    projectId: "my-skripsi-5bd2a",
    storageBucket: "my-skripsi-5bd2a.firebasestorage.app",
    messagingSenderId: "819119066696",
    appId: "1:819119066696:web:f209c1a9551e5654f4d27d",
    measurementId: "G-F1HZC2L35W",
  };

  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }

  // Buat variabel global untuk auth dan db
  window.auth = firebase.auth();
  window.db = firebase.firestore();

  const ADMIN_EMAIL = "admin@sleepeasez.com";

  // =================================================================
  // LOGIKA REGISTER & LOGIN (TIDAK BERUBAH DARI SEBELUMNYA)
  // =================================================================
  // ... (kode register dan login Anda di sini) ...
  const registerForm = document.getElementById("register-form");
  if (registerForm) {
    registerForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const email = document.getElementById("register-email").value;
      const password = document.getElementById("register-password").value;

      window.auth
        .createUserWithEmailAndPassword(email, password)
        .then(() => {
          console.log("Registrasi berhasil, mengarahkan ke onboarding...");
          window.location.href = "/onboarding";
        })
        .catch((error) => {
          alert("Error registrasi: " + error.message);
        });
    });
  }

  const loginFormModal = document.getElementById("login-form-modal");
  if (loginFormModal) {
    loginFormModal.addEventListener("submit", (e) => {
      e.preventDefault();
      const email = document.getElementById("login-email-modal").value;
      const password = document.getElementById("login-password-modal").value;
      window.auth.signInWithEmailAndPassword(email, password).catch((error) => {
        alert("Error login: " + error.message);
      });
    });
  }

  const googleLoginBtn = document.getElementById("google-login-btn");
  if (googleLoginBtn) {
    googleLoginBtn.addEventListener("click", () => {
      const provider = new firebase.auth.GoogleAuthProvider();
      window.auth.signInWithPopup(provider).catch((error) => {
        alert("Gagal login dengan Google: " + error.message);
      });
    });
  }

  // =================================================================
  // "POLISI LALU LINTAS" UTAMA APLIKASI + PANGGIL INITIALIZE PLAYER
  // =================================================================
  window.auth.onAuthStateChanged((user) => {
    const currentPath = window.location.pathname;

    if (user) {
      // --- PENGGUNA TERDETEKSI LOGIN ---
      // PENTING: Panggil initializePlayerPage() DI SINI jika ini halaman player
      if (currentPath.startsWith("/play/")) {
        // Pastikan fungsi initializePlayerPage ada sebelum memanggilnya
        if (typeof initializePlayerPage === "function") {
          initializePlayerPage();
        } else {
          console.error("Fungsi initializePlayerPage tidak ditemukan di play_audio.js.");
        }
      }

      const userDocRef = window.db.collection("users").doc(user.uid);
      userDocRef
        .get()
        .then((doc) => {
          // Pengecekan untuk ADMIN
          if (user.email === ADMIN_EMAIL) {
            if (!currentPath.includes("/admin/")) {
              window.location.href = "/admin/dashboard";
            }
            return;
          }

          // Pengecekan untuk USER BIASA
          if (doc.exists && doc.data().onboardingCompleted) {
            if (currentPath === "/" || currentPath.startsWith("/login") || currentPath.startsWith("/register") || currentPath.startsWith("/onboarding")) {
              // Jika ini bukan halaman player, arahkan ke dashboard
              if (!currentPath.startsWith("/play/")) {
                window.location.href = "/dashboard";
              }
            }
          } else {
            if (!currentPath.startsWith("/onboarding")) {
              window.location.href = "/onboarding";
            }
          }
        })
        .catch((error) => {
          console.error("Gagal memeriksa status onboarding:", error);
        });
    } else {
      // --- PENGGUNA TIDAK LOGIN ---
      // PENTING: Panggil initializePlayerPage() DI SINI juga jika ini halaman player,
      // agar logika seperti menyembunyikan tombol favorit bisa berjalan.
      if (currentPath.startsWith("/play/")) {
        if (typeof initializePlayerPage === "function") {
          initializePlayerPage(); // Panggil dengan user=null
        }
      }

      const protectedPages = ["/dashboard", "/onboarding", "/play", "/admin"];
      if (protectedPages.some((page) => currentPath.startsWith(page) && !currentPath.includes("/login"))) {
        if (currentPath.includes("/admin")) {
          window.location.href = "/admin/login";
        } else {
          window.location.href = "/";
        }
      }
    }
  });
});
