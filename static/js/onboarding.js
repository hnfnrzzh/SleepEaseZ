document.addEventListener("DOMContentLoaded", () => {
  // Inisialisasi Firebase
  const db = firebase.firestore();
  const auth = firebase.auth();

  // Elemen-elemen UI Onboarding
  const quizSteps = document.querySelectorAll(".quiz-step");
  const progressBar = document.getElementById("progress-bar");
  const totalSteps = quizSteps.length;

  let currentStep = 1;
  const userAnswers = {}; // Untuk menyimpan jawaban kuis

  // Fungsi utama untuk pindah langkah
  const goToStep = (stepNumber) => {
    const currentStepDiv = document.querySelector(`.quiz-step[data-step="${currentStep}"]`);
    const nextStepDiv = document.querySelector(`.quiz-step[data-step="${stepNumber}"]`);

    if (currentStepDiv) currentStepDiv.classList.add("hidden");
    if (nextStepDiv) nextStepDiv.classList.remove("hidden");

    currentStep = stepNumber;

    // Update progress bar
    const progress = ((currentStep - 1) / (totalSteps - 1)) * 100;
    if (progressBar) progressBar.style.width = `${progress}%`;
  };

  // --- LOGIKA UNTUK LANGKAH 1: SIMPAN NAMA ---
  const saveNameBtn = document.getElementById("save-name-btn");
  const nameInput = document.getElementById("display-name");

  if (saveNameBtn) {
    saveNameBtn.addEventListener("click", () => {
      const displayName = nameInput.value.trim();
      if (displayName === "") {
        alert("Silakan masukkan nama Anda.");
        return;
      }

      const user = auth.currentUser;
      if (user) {
        db.collection("users")
          .doc(user.uid)
          .set(
            {
              name: displayName,
              email: user.email,
            },
            { merge: true }
          )
          .then(() => {
            console.log("Nama pengguna berhasil disimpan!");
            goToStep(currentStep + 1);
          })
          .catch((error) => {
            console.error("Gagal menyimpan nama: ", error);
            alert("Gagal menyimpan nama Anda.");
          });
      } else {
        alert("Sesi tidak ditemukan, silakan login kembali.");
        window.location.href = "/login";
      }
    });
  }

  // --- LOGIKA UNTUK LANGKAH KUIS (2, 3, 4) ---
  const answerButtons = document.querySelectorAll(".answer-btn");
  answerButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const questionStep = button.closest(".quiz-step").dataset.step;
      userAnswers[`step${questionStep}`] = button.dataset.value;

      // Cek jika ini adalah langkah kuis terakhir
      if (currentStep === totalSteps - 1) {
        // Simpan jawaban kuis dan tandai onboarding selesai
        const user = auth.currentUser;
        if (user) {
          db.collection("users")
            .doc(user.uid)
            .set(
              {
                onboardingCompleted: true,
                onboardingAnswers: userAnswers,
              },
              { merge: true }
            )
            .then(() => {
              console.log("Onboarding selesai dan data disimpan.");
              goToStep(currentStep + 1);
            })
            .catch((error) => {
              console.error("Gagal menyimpan data kuis: ", error);
            });
        }
      } else {
        // Lanjutkan ke langkah berikutnya
        goToStep(currentStep + 1);
      }
    });
  });
});
