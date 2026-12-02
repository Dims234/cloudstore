# CloudStore — Panduan Instalasi Lokal & Deployment AWS

Dokumen ini menjelaskan langkah lengkap menjalankan **CloudStore** secara lokal dengan MySQL maupun melakukan deployment ke arsitektur produksi di **Amazon Web Services (AWS)** menggunakan EC2/Elastic Beanstalk, Amazon RDS (MySQL), Amazon S3, dan Elastic Load Balancer (ELB).

---

## 1. Instalasi & Menjalankan Secara Lokal

### Prasyarat
- Node.js v20+ & npm
- MySQL 8.0+ (opsional saat development lokal; jika `DB_HOST` dikosongkan, aplikasi otomatis memakai local transactional store)

### Langkah Setup
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Import skema database MySQL:**
   ```bash
   mysql -u root -p < database.sql
   ```
3. **Konfigurasi file `.env`:**
   Salin `.env.example` menjadi `.env` lalu sesuaikan kredensial MySQL Anda:
   ```env
   PORT=3000
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=password_mysql_anda
   DB_NAME=cloudstore_db
   STORAGE_DRIVER=local
   ```
4. **Jalankan server development:**
   ```bash
   npm run dev
   ```
5. **Build & jalankan mode produksi:**
   ```bash
   npm run build
   npm start
   ```
6. **Verifikasi Health Check:**
   Buka `http://localhost:3000/health` untuk memastikan status `200 OK`.

---

## 2. Arsitektur Deployment AWS (Production Ready)

```
Internet -> Application Load Balancer (ELB, Health Check: GET /health)
               |
               v
     Auto Scaling Group (EC2 / Elastic Beanstalk Node.js)
        |                               |
        v (MySQL2 Pool, Port 3306)      v (AWS SDK v3, IAM Role)
  Amazon RDS (MySQL 8.0)          Amazon S3 Bucket (Product Images)
```

### Langkah A: Konfigurasi Amazon RDS (MySQL)
1. Buka **AWS Console -> RDS -> Create database**.
2. Pilih engine **MySQL 8.0**, template **Free tier** atau **Production**.
3. Atur **DB instance identifier**: `cloudstore-rds`, **Master username**: `admin`, dan password yang kuat.
4. Pada bagian **Connectivity**:
   - Pilih VPC yang sama dengan EC2 / Elastic Beanstalk.
   - Public access: **No** (direkomendasikan demi keamanan).
   - Buat Security Group baru bernama `sg-cloudstore-rds`.
5. Setelah status **Available**, catat **Endpoint** (contoh: `cloudstore-rds.xxxx.ap-southeast-1.rds.amazonaws.com`).
6. Import `database.sql` ke RDS dari bastion/EC2 instance:
   ```bash
   mysql -h <RDS_ENDPOINT> -u admin -p < database.sql
   ```

### Langkah B: Konfigurasi Amazon S3 Bucket
1. Buka **AWS Console -> S3 -> Create bucket**.
2. Beri nama bucket unik, misal: `cloudstore-media-ap-southeast-1`.
3. Pada **Block Public Access**, sesuaikan agar gambar produk (`/products/*`) dapat diakses publik melalui **Bucket Policy** read-only (`s3:GetObject`) atau CloudFront CDN:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "PublicReadProductImages",
         "Effect": "Allow",
         "Principal": "*",
         "Action": "s3:GetObject",
         "Resource": "arn:aws:s3:::cloudstore-media-ap-southeast-1/products/*"
       }
     ]
   }
   ```

### Langkah C: Konfigurasi IAM Role untuk EC2 / Elastic Beanstalk
Gunakan **IAM Role** agar aplikasi tidak perlu menyimpan `AWS_ACCESS_KEY_ID` dan `AWS_SECRET_ACCESS_KEY` secara manual di server:
1. Buka **IAM -> Policies -> Create policy**:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:DeleteObject", "s3:GetObject"],
         "Resource": "arn:aws:s3:::cloudstore-media-ap-southeast-1/products/*"
       }
     ]
   }
   ```
2. Buat **IAM Role** untuk service **EC2**, attach policy di atas, lalu kaitkan IAM Role tersebut ke EC2 Instance / Elastic Beanstalk Instance Profile.

### Langkah D: Konfigurasi Security Groups
1. **`sg-cloudstore-alb` (Load Balancer):**
   - Inbound: HTTP `80` & HTTPS `443` dari `0.0.0.0/0`.
2. **`sg-cloudstore-app` (EC2 / Elastic Beanstalk):**
   - Inbound: Port `3000` hanya dari `sg-cloudstore-alb` (Source Security Group).
   - Inbound: SSH `22` hanya dari IP administrator (jika memakai EC2).
3. **`sg-cloudstore-rds` (Amazon RDS):**
   - Inbound: MySQL/Aurora `3306` hanya dari `sg-cloudstore-app`.

### Langkah E: Deploy Aplikasi ke Elastic Beanstalk atau EC2
1. Set Environment Properties pada Elastic Beanstalk / `.env` pada EC2:
   ```env
   NODE_ENV=production
   PORT=3000
   DB_HOST=<RDS_ENDPOINT>
   DB_PORT=3306
   DB_USER=admin
   DB_PASSWORD=<RDS_PASSWORD>
   DB_NAME=cloudstore_db
   DB_SSL=true
   STORAGE_DRIVER=s3
   AWS_REGION=ap-southeast-1
   AWS_S3_BUCKET=cloudstore-media-ap-southeast-1
   ```
2. Jalankan build & start:
   ```bash
   npm ci
   npm run build
   npm start
   ```
3. Pada **Target Group** Elastic Load Balancer (ELB), atur **Health check path** ke `/health` (HTTP `200 OK`).
