<script setup>
import { ref, onMounted } from 'vue';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const courses = ref([]);
const studentName = ref('');
const selectedCourse = ref('');
const message = ref('');
const loading = ref(false);
const enrollments = ref([]);
const statusLoading = ref(false);

const fetchCourses = async () => {
  try {
    const res = await fetch(`${API_URL}/api/courses`);
    courses.value = await res.json();
  } catch (err) {
    console.error('Failed to fetch courses:', err);
  }
};

const submitEnrollment = async () => {
  if (!studentName.value || !selectedCourse.value) {
    message.value = 'Please fill in your name and select a course.';
    return;
  }

  loading.value = true;
  message.value = 'Submitting request to queue...';

  try {
    const res = await fetch(`${API_URL}/api/enrollments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentName: studentName.value,
        courseId: selectedCourse.value
      })
    });

    const data = await res.json();
    if (res.status === 202) {
      message.value = 'Request accepted! Processing in background...';
      const newEnrollment = {
          id: data.data.enrollmentId,
          courseId: selectedCourse.value,
          status: 'PENDING',
          updatedAt: new Date().toISOString()
      };
      enrollments.value.unshift(newEnrollment);
      pollStatus(data.data.enrollmentId);
    } else {
      message.value = 'Error: ' + data.message;
    }
  } catch (err) {
    message.value = 'Failed to submit: ' + err.message;
  } finally {
    loading.value = false;
  }
};

const pollStatus = async (id) => {
    let attempts = 0;
    const interval = setInterval(async () => {
        try {
            const res = await fetch(`${API_URL}/api/enrollments/${id}`);
            const data = await res.json();
            
            const index = enrollments.value.findIndex(e => e.id === id);
            if (index !== -1) {
                enrollments.value[index].status = data.status;
                if (data.reason) enrollments.value[index].reason = data.reason;
                enrollments.value[index].updatedAt = data.updatedAt || enrollments.value[index].updatedAt;
            }

            if (data.status === 'CONFIRMED' || data.status === 'REJECTED' || attempts > 20) {
                clearInterval(interval);
                if (data.status === 'CONFIRMED') {
                    fetchCourses();
                }
            }
        } catch (err) {
            console.error('Polling failed:', err);
        }
        attempts++;
    }, 2000);
};

onMounted(() => {
  fetchCourses();
});
</script>

<template>
  <div class="container">
    <header>
      <h1>SI-WAR 🎓</h1>
      <p class="subtitle">Academic Enrollment Simulator (Event-Driven with Kafka)</p>
    </header>

    <main>
      <section class="form-card">
        <h2>Ambil Mata Kuliah (IRS)</h2>
        <div class="form-group">
          <label>Nama Mahasiswa</label>
          <input v-model="studentName" type="text" placeholder="Masukkan nama Anda..." />
        </div>
        
        <div class="form-group">
          <label>Pilih Mata Kuliah</label>
          <select v-model="selectedCourse">
            <option value="" disabled>-- Pilih Matkul --</option>
            <option v-for="c in courses" :key="c.id" :value="c.code" :disabled="c.capacity <= 0">
              {{ c.code }} - {{ c.name }} (SKS: {{ c.credits }} | Sisa: {{ c.capacity }})
            </option>
          </select>
        </div>

        <button @click="submitEnrollment" :disabled="loading" class="btn-primary">
          {{ loading ? 'Mengirim...' : 'Ambil Mata Kuliah' }}
        </button>
        
        <p v-if="message" class="status-msg">{{ message }}</p>
      </section>

      <section class="status-card">
        <h2>Riwayat Antrean Pendaftaran</h2>
        <div v-if="enrollments.length === 0" class="empty-state">
          Belum ada pendaftaran.
        </div>
        <div v-else class="enrollment-list">
          <div v-for="e in enrollments" :key="e.id" :class="['enrollment-item', e.status.toLowerCase()]">
            <div class="item-header">
              <span class="course-code">{{ e.courseId }}</span>
              <span :class="['status-badge', e.status.toLowerCase()]">{{ e.status }}</span>
            </div>
            <div class="item-body">
              <small>ID: {{ e.id }}</small>
              <p v-if="e.reason" class="reason text-danger">{{ e.reason }}</p>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer class="footer">
      <p>Built with Bun + Elysia + Kafka + Drizzle ORM + Vue 3</p>
    </footer>
  </div>
</template>

<style>
:root {
  --primary: #aa3bff;
  --primary-hover: #912edb;
  --bg-color: #f8f9fa;
  --card-bg: #ffffff;
  --text-main: #333;
  --text-muted: #666;
  --success: #28a745;
  --pending: #ffc107;
  --danger: #dc3545;
  --border-color: #dee2e6;
}

body {
  background-color: var(--bg-color);
  color: var(--text-main);
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
  margin: 0;
  padding: 0;
}

.container {
  max-width: 900px;
  margin: 0 auto;
  padding: 40px 20px;
}

header {
  text-align: center;
  margin-bottom: 40px;
}

header h1 {
  font-size: 2.5rem;
  margin-bottom: 5px;
  color: var(--primary);
}

.subtitle {
  color: var(--text-muted);
  font-size: 1.1rem;
}

main {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 30px;
}

@media (max-width: 768px) {
  main {
    grid-template-columns: 1fr;
  }
}

.form-card, .status-card {
  background: var(--card-bg);
  padding: 25px;
  border-radius: 12px;
  box-shadow: 0 4px 6px rgba(0,0,0,0.05);
  border: 1px solid var(--border-color);
}

h2 {
  font-size: 1.25rem;
  margin-top: 0;
  margin-bottom: 20px;
  border-bottom: 2px solid var(--bg-color);
  padding-bottom: 10px;
}

.form-group {
  margin-bottom: 15px;
}

.form-group label {
  display: block;
  font-weight: 600;
  margin-bottom: 5px;
  font-size: 0.9rem;
}

input, select {
  width: 100%;
  padding: 10px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  font-size: 1rem;
  box-sizing: border-box;
}

.btn-primary {
  width: 100%;
  padding: 12px;
  background-color: var(--primary);
  color: white;
  border: none;
  border-radius: 6px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s;
  margin-top: 10px;
}

.btn-primary:hover:not(:disabled) {
  background-color: var(--primary-hover);
}

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.status-msg {
  margin-top: 15px;
  font-size: 0.9rem;
  color: var(--primary);
  font-style: italic;
}

.empty-state {
  color: var(--text-muted);
  text-align: center;
  padding: 20px;
  font-style: italic;
}

.enrollment-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 400px;
  overflow-y: auto;
}

.enrollment-item {
  padding: 12px;
  border-radius: 8px;
  border-left: 4px solid #ccc;
  background: #fdfdfd;
  box-shadow: 0 2px 4px rgba(0,0,0,0.02);
}

.enrollment-item.confirmed { border-left-color: var(--success); }
.enrollment-item.pending { border-left-color: var(--pending); }
.enrollment-item.rejected { border-left-color: var(--danger); }

.item-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 5px;
}

.course-code {
  font-weight: bold;
}

.status-badge {
  font-size: 0.75rem;
  padding: 2px 8px;
  border-radius: 12px;
  text-transform: uppercase;
  font-weight: bold;
}

.status-badge.confirmed { background: #d4edda; color: #155724; }
.status-badge.pending { background: #fff3cd; color: #856404; }
.status-badge.rejected { background: #f8d7da; color: #721c24; }

.item-body {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.reason {
  margin-top: 5px;
  font-weight: 500;
}

.text-danger { color: var(--danger); }

.footer {
  margin-top: 50px;
  text-align: center;
  font-size: 0.85rem;
  color: var(--text-muted);
}
</style>
