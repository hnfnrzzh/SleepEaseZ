document.addEventListener("DOMContentLoaded", () => {
  const db = firebase.firestore();

  // --- Logika Tambah Data ---
  const addForm = document.getElementById("add-audio-form");
  if (addForm) {
    addForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const tagsArray = addForm.tags.value.split(",").map((tag) => tag.trim());
      const newAudioData = {
        title: addForm.title.value,
        creator: addForm.creator.value,
        category: addForm.category.value,
        duration_in_seconds: parseInt(addForm.duration.value, 10),
        description: addForm.description.value,
        tags: tagsArray,
        imageUrl: addForm.imageUrl.value,
        audioUrl: addForm.audioUrl.value,
        sourceUrl: addForm.sourceUrl.value,
      };
      db.collection("audios")
        .add(newAudioData)
        .then(() => {
          window.location.reload();
        })
        .catch((err) => {
          console.error("Error menambah dokumen: ", err);
        });
    });
  }

  // --- Logika Hapus Data ---
  const deleteButtons = document.querySelectorAll(".delete-btn");
  deleteButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const docId = btn.dataset.id;
      if (confirm("Apakah Anda yakin ingin menghapus audio ini?")) {
        db.collection("audios")
          .doc(docId)
          .delete()
          .then(() => {
            window.location.reload();
          })
          .catch((err) => {
            console.error("Error menghapus dokumen: ", err);
          });
      }
    });
  });

  // --- LOGIKA EDIT AUDIO ---
  const editModal = document.getElementById("edit-modal");
  const editForm = document.getElementById("edit-audio-form");
  const closeEditModalBtn = document.getElementById("close-edit-modal-btn");
  const editButtons = document.querySelectorAll(".edit-btn");

  const closeEditModal = () => {
    if (editModal) editModal.style.display = "none";
  };

  // Buka modal saat tombol "Edit" diklik
  editButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const docId = btn.dataset.id;
      const audioRef = db.collection("audios").doc(docId);

      audioRef.get().then((doc) => {
        if (doc.exists) {
          const data = doc.data();

          // ============================================
          //           PERUBAHAN KUNCI DI SINI
          // ============================================
          let tagsValue = ""; // Siapkan variabel kosong
          if (Array.isArray(data.tags)) {
            // Jika 'tags' adalah array, gabungkan jadi string
            tagsValue = data.tags.join(", ");
          } else if (typeof data.tags === "string") {
            // Jika 'tags' sudah berupa string, gunakan langsung
            tagsValue = data.tags;
          }

          // Isi form di dalam modal dengan data lama
          document.getElementById("edit-doc-id").value = docId;
          document.getElementById("edit-tags").value = tagsValue; // Gunakan variabel yang sudah aman

          // ... (lanjutan kode untuk mengisi input lain) ...
          document.getElementById("edit-title").value = data.title;
          document.getElementById("edit-creator").value = data.creator;
          document.getElementById("edit-category").value = data.category;
          document.getElementById("edit-duration").value = data.duration_in_seconds;
          document.getElementById("edit-description").value = data.description;
          document.getElementById("edit-imageUrl").value = data.imageUrl;
          document.getElementById("edit-audioUrl").value = data.audioUrl;
          document.getElementById("edit-sourceUrl").value = data.sourceUrl || "";

          // Tampilkan modal
          editModal.style.display = "flex";
        }
      });
    });
  });
  if (editForm) {
    editForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const docId = document.getElementById("edit-doc-id").value;
      const tagsArray = document
        .getElementById("edit-tags")
        .value.split(",")
        .map((tag) => tag.trim());
      const updatedData = {
        title: document.getElementById("edit-title").value,
        creator: document.getElementById("edit-creator").value,
        category: document.getElementById("edit-category").value,
        duration_in_seconds: parseInt(document.getElementById("edit-duration").value, 10),
        description: document.getElementById("edit-description").value,
        tags: tagsArray,
        imageUrl: document.getElementById("edit-imageUrl").value,
        audioUrl: document.getElementById("edit-audioUrl").value,
        sourceUrl: document.getElementById("edit-sourceUrl").value,
      };

      db.collection("audios")
        .doc(docId)
        .update(updatedData)
        .then(() => {
          closeEditModal();
          window.location.reload();
        });
    });
  }

  if (closeEditModalBtn) {
    closeEditModalBtn.addEventListener("click", closeEditModal);
  }
});
