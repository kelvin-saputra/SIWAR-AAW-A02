# SI-WAR Event-Driven Architecture
Pada project ini saya membuat aplikasi sederhana yang mensimulasikan sistem pendaftaran mata kuliah seperti SIAK-WAR menggunakan Kafka dan Drizzle ORM.

## 1. Asumsi dan Skenario Bisnis
**Service:**
Pada tugas ini saya mengasumsikan bahwa sistem yang dibuat harus dalam bentuk microservice dan tidak memikirkan terkait dengan optimisasi tingkat DB seperti pembuatan master and slave DB. Selain itu, Business Flow yang digunakan pada IRS ini tidak secara langsung mirip dengan SIAK-WAR UI yang sebenarnya, melainkan hasil modifikasi untuk memenuhi kebutuhan dari tugas ini. Terdapat beberapa service yang digunakan yaitu:
  1. `frontend` (Web UI): Antarmuka berbasis Vue 3 yang memungkinkan mahasiswa memilih mata kuliah dan memantau status antrean secara visual.
  2. `enrollment-service` (Producer/Gate): Bertugas sebagai gerbang utama API untuk mahasiswa saat berebut klik "Tambahkan" di SI-WAR. Kini sudah menyediakan endpoint katalog mata kuliah.
  3. `enrollment-worker` (Consumer & Producer): Komponen utama yang bekerja di balik layar untuk memvalidasi apakah kelas bentrok, apakah tiket masih ada, dan mengurangi kapasitas. Service ini yang akan berinteraksi langsung dengan Database PostgreSQL menggunakan Drizzle ORM. *Beban berat ini dipindahkan ke worker agar API Server tidak crash / down saat menerima ribuan request bersamaan*.
  4. `billing-service` (Consumer): Komponen yang bertugas mengkalkulasi sks yang diambil dan memproses integrasi ke sistem Tagihan UI (Host2Host/BOP/Siak-Keuangan).
  5. `notification-service` (Consumer): Komponen yang bertugas mengirimkan pesan konfirmasi pengisian mata kuliah.

**Mengapa Service dan DB dipisah seperti arsitektur SI-WAR UI?**
1. Pada saat war berlangsung, diekspektasikan terdapat ribuan mahasiswa menekan klik "Ambil SKS" dalam rentang 1 menit. Jika Web Server API ditahan untuk booking DB satu per satu, Server akan lumpuh total. Dengan membagi beban, dimana server API hanya melempar event pesan mem-booking ke Kafka Queue lalu merespons dengan HTTP Status 202 ke browser `"Pendaftaran diterima dalam antrean"`. Layar pengguna langsung *update*.
2. `enrollment-worker` menarik data pendaftaran itu pelan-pelan dari antrean *(Queue)* ke Database PostgreSQL menggunakan Drizzle tanpa membuat beban terhadap kapasitas maksimal DB. Walau di layar tertera "Memproses antrean", Server dan DB aman dari *Down*.
3. Jika Server Billing sedang gangguan dari Bank Host2Host, `billing-service` boleh saja mati. `enrollment-worker` akan tetap bisa mendaftarkan mahasiswa, menyimpan IRS mereka. Hitungan BOP bisa diproses mundur nanti saat bank hidup kembali dengan membaca ulang Queue `enrollment.processed`.

- **Topik Kafka:**
  - `enrollment.requested`: Mahasiswa menekan IRS (Mencoba masuk antrean).
  - `enrollment.processed`: Worker berhasil (IRS didapat) atau Kelas sudah penuh.

## 2. Question
### A. Demonstrasi Event Dikirim, Disimpan, dan Diproses secara Real-Time
- **Dikirim:** Saat hit API POST `/api/enrollments`, `enrollment-service` bertindak sebagai *Producer* dan segera mengirimkan payload *message* pendaftaran ke Kafka.
- **Disimpan:** Pesan disimpan dan diurutkan di dalam topik `enrollment.requested` pada Message Broker Kafka. Sekalipun proses *worker* sedang padat, terkendala, atau mati, pesan pendaftaran user ini **tidak hilang** dan antrean terjamin aman.
- **Diproses Real-Time dan Paralel:** Begitu antrean ditarik (*polling*) oleh `enrollment-worker`, validasi dilakukan ke Database Drizzle PostgreSQL. Jika kuota mata kuliah masih ada, *worker* menerbitkan status `CONFIRMED` ke topik baru, yaitu `enrollment.processed`. Event baru ini kemudian langsung di consume secara paralel oleh `notification-service` dan `billing-service` di millidetik yang sama tanpa mem-blocking kinerja satu sama lain.

### B. Pengujian (Testing) Mekanisme Asynchronous
Saat Anda mengirim *request* POST:
```bash
curl -X POST http://localhost:3000/api/enrollments \
-H "Content-Type: application/json" \
-d '{"studentName": "John Doe", "courseId": "CS101"}'
```
API secara instan langsung memberikan HTTP Status `202 Accepted` bersama *response* JSON dalam waktu milidetik:
```json
{
  "status": "success",
  "message": "Your enrollment request has been received and is being processed in the background.",
  "data": { "enrollmentId": "ab12cd34..." }
}
```
*User dapat langsung kembali menggunakan layar browser tanpa jeda, dan tidak perlu menunggu proses sistem backend melakukan validasi antrean terkait dengan ketersediaan kelas, sisa kuota, kalkulasi hitungan IRS, atau notifikasi.* 

Sementara itu **di balik layar**, Docker CLI akan menunjukkan alur estafet komunikasi lintas *Service* secara dinamis:
```text
[api]         | 📤 [Enrollment API] Published 'enrollment.requested' event for John Doe
[worker]      | 📥 [Worker] Received enrollment request: ab12cd34...
[worker]      | ⏳ [Worker] Checking database via Drizzle for course capacity CS101...
[worker]      | 📤 [Worker] Finished processing. Result: CONFIRMED. Drizzle DB updated!
[billing]     | 📥 [Billing Service] Student John Doe successfully enrolled in CS101 (Programming Foundations).
[notification]| 📥 [Notification Service] Received processed event for ab12cd34...
[billing]     | ⏳ [Billing Service] Calculating SKS bill for 4 credits...
[notification]| ✅ [Notification Service] Sending SUCCESS notification to John Doe: "Welcome! Your enrollment for CS101 is confirmed."
[billing]     | ✅ [Billing Service] New Bill: Rp 2.000.000 (Invoice: INV-ab12cd) issued for John Doe.
```
Proses seperti ini yang sering kita kenal dengan arsitektur **Asynchronous Event-Driven Microservices**. Seluruh sistem bergerak melalui Reaksi (*Reactive*).

### C. Perbedaan dengan Request-Response Biasa (Synchronous)
| Aspek | Request-Response Biasa (Synchronous / REST API) | Event-Driven (Asynchronous / Kafka) |
| :--- | :--- | :--- |
| **Ketergantungan (Coupling)** | **Tinggi (Tightly Coupled).** API Enrollment harus tau URL API Email dan menunggu Email API selesai. | **Rendah (Loosely Coupled).** API Enrollment tidak peduli tentang Email. Ia hanya menaruh pesan di Kafka. |
| **Response Time UI** | Lambat. Harus menunggu cek DB dan kirim email selesai baru me-return HTTP 200. | Sangat Cepat. API hanya mengantarkan pesan ke Kafka dan langsung me-return HTTP 202. |
| **Toleransi Kegagalan (Resiliency)**| Jika service Email mati, user gagal mendaftar / API menjadi lambat (timeout). | Jika service Email mati, user tetap berhasil mendaftar via API. Pesan email akan mengantri di Kafka dan dikirim saat service Email hidup kembali. |

## 3. Cara Menjalankan Skenario

1. **Jalankan Seluruh Layanan dengan Docker:**
   Semua infrastruktur (Kafka & DB) beserta ke-4 Service Backend dan Frontend (Web Vue) telah disatukan secara rapi dalam satu konfigurasi kontainer `docker-compose.yml` di *root folder* proyek. Worker akan secara otomatis merekonstruksi struktur *database* lokal dan *seeding* datanya. 
   Pastikan port 3000 (API), 5173 (Frontend Vue), 5432 (PostgreSQL db), 8080 (Kafka UI), dan 9092 (Kafka broker) tidak sedang dipakai *(kosong)* sebelum di run. Cukup jalankan satu perintah berikut di *terminal* yang mengarah pada direktori `A02`:
   ```bash
   docker-compose up --build
   ```

2. **Kirim Event (Pengujian):**
   Gunakan Postman, cURL, atau frontend untuk POST ke `http://localhost:3000/api/enrollments` dengan *body JSON*:
   `{"studentName": "Kelvin", "courseId": "CS101"}`

3. **Amati Terminal:**
   Lihat bagaimana CLI di setiap terminal berinteraksi satu sama lain secara otomatis (Real-Time)!

4. **Monitoring via Kafka UI:**
   Buka browser dan akses `http://localhost:8080`. Di sini Anda dapat melihat topik `enrollment.requested` dan `enrollment.processed`, melihat jumlah pesan, serta isi dari pesan tersebut secara visual.

## 4. Penggunaan AI
Penggunaan AI dalam pengerjaan tugas ini digunakan dalam generate frontend karena tidak memiliki keterkaitan dengan tugas ini namun dapat memudahkan dalam proses testing