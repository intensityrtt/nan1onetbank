# EDNAN1 O-NET BANK : ระบบคลังข้อสอบ O-NET อัจฉริยะ สพป.น่าน เขต 1

ระบบคลังข้อสอบและบริหารจัดการมาตรฐานการทดสอบทางการศึกษาระดับชาติขั้นพื้นฐาน (O-NET) สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1 (สพป.น่าน เขต 1) ขับเคลื่อนด้วยเทคโนโลยี **Google Apps Script (GAS)**, **Google Sheets Database**, **Google Drive & Docs API** ผสานพลัง **Gemini Multimodal AI & Vector Embeddings** เพื่อการสกัดข้อสอบอัตโนมัติ (AI OCR), การจับคู่ตัวชี้วัดตาม Test Blueprint 2569, การสืบค้นเชิงความหมาย (Semantic Search) และการจัดชุดข้อสอบส่งออกเป็นเอกสาร PDF มาตรฐาน A4

---

## 📌 สารบัญ (Table of Contents)

1. [ภาพรวมโครงการ (Project Overview)](#1-ภาพรวมโครงการ-project-overview)
2. [สถาปัตยกรรมและเทคโนโลยีที่ใช้ (Architecture & Tech Stack)](#2-สถาปัตยกรรมและเทคโนโลยีที่ใช้-architecture--tech-stack)
3. [โครงสร้างไฟล์ในโปรเจกต์ (Project Directory Structure)](#3-โครงสร้างไฟล์ในโปรเจกต์-project-directory-structure)
4. [โครงสร้างฐานข้อมูล (Database Schema)](#4-โครงสร้างฐานข้อมูล-database-schema)
5. [ฟังก์ชันและระบบการทำงานหลัก (Core Features & Modules)](#5-ฟังก์ชันและระบบการทำงานหลัก-core-features--modules)
   - [5.1 ระบบความปลอดภัยและการจัดการสิทธิ์ (Authentication & Roles)](#51-ระบบความปลอดภัยและการจัดการสิทธิ์-authentication--roles)
   - [5.2 ระบบโครงสร้างผังการสร้างข้อสอบ (Test Blueprint 2569 Engine)](#52-ระบบโครงสร้างผังการสร้างข้อสอบ-test-blueprint-2569-engine)
   - [5.3 ระบบประมวลผลไฟล์และ AI Multimodal OCR (Import Engine)](#53-ระบบประมวลผลไฟล์และ-ai-multimodal-ocr-import-engine)
   - [5.4 ระบบสืบค้นอัจฉริยะและ Vector Search (Search Engine)](#54-ระบบสืบค้นอัจฉริยะและ-vector-search-search-engine)
   - [5.5 ระบบเฉลยละเอียดและวิเคราะห์ข้อสอบ (Solution Viewer & Editor)](#55-ระบบเฉลยละเอียดและวิเคราะห์ข้อสอบ-solution-viewer--editor)
   - [5.6 ระบบจัดชุดข้อสอบและส่งออกไฟล์ PDF (Export Engine)](#56-ระบบจัดชุดข้อสอบและส่งออกไฟล์-pdf-export-engine)
6. [การตั้งค่าและการติดตั้ง (Installation & Deployment Guide)](#6-การตั้งค่าและการติดตั้ง-installation--deployment-guide)
7. [การตั้งค่า Script Properties](#7-การตั้งค่า-script-properties)
8. [คู่มือการเชื่อมต่อและ Push ขึ้น GitHub (GitHub Workflow)](#8-คู่มือการเชื่อมต่อและ-push-ขึ้น-github-github-workflow)

---

## 1. ภาพรวมโครงการ (Project Overview)

**EDNAN1 O-NET BANK** ถูกออกแบบและพัฒนาขึ้นเพื่อแก้ปัญหาการจัดเก็บและการนำข้อสอบเก่า O-NET มาใช้ซ้ำของครูผู้สอนในสังกัด สพป.น่าน เขต 1 โดยมีเป้าหมายหลัก:
* จัดเก็บข้อสอบ O-NET ชั้นประถมศึกษาปีที่ 6 (ป.6) และมัธยมศึกษาปีที่ 3 (ม.3) ย้อนหลังอย่างเป็นระบบ
* จัดหมวดหมู่ข้อสอบตามมาตรฐานและตัวชี้วัดของ สพฐ. และผังข้อสอบ สทศ. (Test Blueprint 2569) ครอบคลุม 4 กลุ่มสาระการเรียนรู้หลัก (ภาษาไทย, คณิตศาสตร์, วิทยาศาสตร์, ภาษาอังกฤษ)
* นำเข้าข้อสอบจากไฟล์ PDF ต้นฉบับผ่าน AI Vision (Gemini 3.7 / 2.5 / 2.0 Flash) สกัดข้อความ รูปภาพ ตัดภาพข้อสอบ (Crop) ระบุตัวเลือก และวิเคราะห์ความยากง่ายโดยอัตโนมัติ
* ระบบค้นหาข้อสอบแบบหลายมิติ ทั้งแบบกรองตามตัวชี้วัด/ปีการศึกษา, ค้นหาตามคำสำคัญ (Full-text Search) และค้นหาความคล้ายคลึงทางความหมายด้วยเวกเตอร์ (Semantic Vector Search)
* อำนวยความสะดวกให้ครูเลือกข้อสอบลงตะกร้า (Cart) และคลิกส่งออกเป็นเอกสารแบบทดสอบ PDF ขนาด A4 พร้อมหัวกระดาษของโรงเรียนและใบเฉลยคำตอบได้ทันที

---

## 2. สถาปัตยกรรมและเทคโนโลยีที่ใช้ (Architecture & Tech Stack)

```mermaid
flowchart TD
    subgraph Frontend["Frontend Client (Web Browser)"]
        UI["SPA Interface (Bootstrap 5 + WCAG AAA)"]
        PDFJS["PDF.js Client-side Rendering"]
        Canvas["Interactive Bounding Box Cropper"]
        Cart["Exam Basket & Cart Manager"]
    end

    subgraph BackendGAS["Google Apps Script Backend (V8 Engine)"]
        Router["Code.gs (doGet / doPost / RPC Router)"]
        Auth["Session & Password Manager (SHA-256)"]
        IE["ImportEngine.gs (AI Multimodal OCR & Key Rotation)"]
        SE["SearchEngine.gs (Vector Cosine Sim & Filters)"]
        EE["ExportEngine.gs (Google Docs to A4 PDF Builder)"]
        BM["BlueprintMaster.gs (Test Blueprint 2569 Taxonomy)"]
        DB["DBManager.gs (Google Sheets ORM / DAL)"]
    end

    subgraph ExternalServices["External Cloud & AI Services"]
        GeminiAPI["Google Gemini API (3.7 / 2.5 / 2.0 Flash & Embeddings)"]
        GSheet["Google Sheets (Relational DB Storage)"]
        GDrive["Google Drive (Hierarchical Asset Storage)"]
        GDoc["Google Docs API (Document Compilation)"]
    end

    Frontend -->|google.script.run / HTTP REST| Router
    Router --> Auth
    Router --> IE
    Router --> SE
    Router --> EE
    Router --> BM
    Router --> DB

    IE -->|Multimodal Prompt & Embeddings| GeminiAPI
    IE -->|Store Images & PDFs| GDrive
    DB -->|CRUD Operations| GSheet
    SE -->|Read Questions & Cosine Match| DB
    SE -->|Query Embeddings| GeminiAPI
    EE -->|Create Doc & Render A4| GDoc
    EE -->|Export PDF| GDrive
```

### รายการเทคโนโลยีหลัก:
* **Runtime**: Google Apps Script (V8 Engine)
* **Frontend**: HTML5, CSS3, JavaScript (ES6+), Bootstrap 5.3.0, FontAwesome 6, SweetAlert2, PDF.js v3.11.174
* **AI Model Engine**:
  * `gemini-3.7-flash`, `gemini-2.5-flash`, `gemini-2.5-pro`, `gemini-2.0-flash` (Vision & OCR Analysis)
  * `text-embedding-004` (768-dimensional Vector Embeddings สำหรับการค้นหาแบบ Semantic)
* **Database**: Google Sheets (ใช้เป็น NoSQL/Relational Data Store เชื่อมต่อผ่าน SpreadsheetApp)
* **Document & File Services**:
  * Google Drive API (`DriveApp`) จัดการโฟลเดอร์และไฟล์ภาพข้อสอบ
  * Google Docs API (`DocumentApp`) จัดเลย์เอาต์หน้าข้อสอบ A4 และแปลงเป็น PDF อัตโนมัติ

---

## 3. โครงสร้างไฟล์ในโปรเจกต์ (Project Directory Structure)

| ชื่อไฟล์ / โฟลเดอร์ | ขนาด | หน้าที่และความรับผิดชอบ |
|---|---|---|
| `appsscript.json` | 96 B | Manifest configuration file ของ Google Apps Script (Timezone: `Asia/Bangkok`, Runtime: `V8`) |
| `Code.gs` | 113.2 KB | จุดศูนย์กลางของระบบ ควบคุม `doGet()`, `doPost()` RESTful API, RPC handlers และระบบจัดการ Session Token |
| `DBManager.gs` | 38.5 KB | Data Access Layer (DAL) จัดการตารางข้อมูลใน Google Sheets (`Questions`, `Users`, `Analytics`, `AI_History`) |
| `ImportEngine.gs` | 38.0 KB | ตัวขับเคลื่อนการนำเข้าไฟล์ PDF, หมุนเวียน Gemini API Keys, สกัด OCR, ตัดภาพคำถาม-เฉลย, และสร้าง Vector Embeddings |
| `SearchEngine.gs` | 9.4 KB | ระบบสืบค้นข้อสอบ กรองตามระดับชั้น สาระ ตัวชี้วัด รูปแบบข้อสอบ คำสำคัญ และคำนวณ Cosine Similarity |
| `ExportEngine.gs` | 12.2 KB | ตัวสร้างไฟล์ข้อสอบขนาด A4 ผ่าน Google Document ใส่หัวกระดาษ สัญลักษณ์โรงเรียน เรียงภาพข้อสอบ และส่งออกเป็น PDF |
| `BlueprintMaster.gs` | 96.6 KB | ฐานข้อมูลโครงสร้าง Test Blueprint 2569 ครอบคลุม ป.6 และ ม.3 ทั้ง 4 วิชา พร้อมระบบ AI Re-alignment |
| `index.html` | 516.9 KB | หน้าเว็บหลัก (SPA) รวม CSS และโมดูลหน้าจอทั้งหมด เพื่อแสดงผลบน Google Apps Script Web App |
| `AdminView.html` | 156.0 KB | หน้าจอสำหรับผู้ดูแลระบบ: อัปโหลด PDF, สกัด OCR ด้วย AI, ลากตัด Bounding Box, ตรวจสอบความถูกต้อง |
| `SearchView.html` | 71.2 KB | หน้าจอค้นหาข้อสอบสำหรับครูผู้สอน: ตัวกรองขั้นสูง, แสดงตัวอย่างข้อสอบ, ระบบตะกร้าข้อสอบ, ปุ่มส่งออก PDF |
| `SolView.html` | 32.9 KB | หน้าจอดูเฉลยละเอียด (Detailed Solution), แก้ไขคำอธิบาย, แนบภาพเฉลย และแสดงสูตรคณิตศาสตร์ |
| `UserManagementView.html` | 15.4 KB | หน้าจอจัดการผู้ใช้งาน: อนุมัติสมาชิกใหม่, กำหนดสิทธิ์ (Admin / Supervisor / Teacher), กำหนดกลุ่มโรงเรียน |
| `LoginView.html` | 134.6 KB | หน้าจอยืนยันตัวตน: เข้าสู่ระบบ, ลงทะเบียนผู้ใช้ใหม่, แสดงข้อกำหนดและเงื่อนไขการใช้งาน |
| `CSS.html` | 9.1 KB | สไตล์ชีตหลัก รองรับชุดสี High-Contrast (Royal Indigo & Vivid Pink) ตามมาตรฐาน WCAG AAA |
| `Test Blueptint-69/` | ~31 MB | เอกสารผังการสร้างข้อสอบ O-NET ปีการศึกษา 2569 ฉบับทางการของ สทศ. (ป.6 และ ม.3 ทั้ง 4 กลุ่มสาระ) |
| `.gitignore` | 165 B | กำหนดข้อยกเว้นไม่ให้อัปโหลดไฟล์ระบบ Windows (`desktop.ini`), ชอร์ตคัต Google Drive (`*.gscript`, `*.gsheet`) |

---

## 4. โครงสร้างฐานข้อมูล (Database Schema)

ระบบใช้ Google Spreadsheet ID: `1eCq9WCct8hBbEiX-RuhxR-r5dhDI8IfxkMLi2VUUSCs` แบ่งออกเป็น 4 ชีตหลัก:

### 1) ชีต `Questions` (ตารางจัดเก็บข้อสอบ)
| ลำดับคอลัมน์ | ชื่อฟิลด์ | ประเภทข้อมูล | คำอธิบาย |
|:---:|---|---|---|
| 1 | `QuestionID` | String | รหัสข้อสอบเฉพาะ (เช่น `Q_TH_P6_2566_01`) |
| 2 | `Grade` | String | ระดับชั้น (`ป.6` หรือ `ม.3`) |
| 3 | `Subject` | String | กลุ่มสาระฯ (`ภาษาไทย`, `คณิตศาสตร์`, `วิทยาศาสตร์`, `ภาษาอังกฤษ`) |
| 4 | `Year` | Number | ปีการศึกษาที่จัดสอบ (เช่น `2565`, `2566`, `2567`) |
| 5 | `QuestionNumber` | Number | ข้อที่ในแบบทดสอบ |
| 6 | `QuestionImage` | String | Google Drive File ID หรือ URL ของภาพข้อสอบที่ตัดแล้ว |
| 7 | `OCRText` | String | ข้อความตัวบทคำถามและตัวเลือกที่สกัดได้จาก AI |
| 8-11 | `ChoiceA` - `ChoiceD` | String | ข้อความตัวเลือก 1, 2, 3, 4 |
| 12 | `Answer` | String | ตัวเลือกคำตอบที่ถูกต้อง (เช่น `1`, `2`, `3`, `4` หรือค่าตัวเลขในข้อระบาย) |
| 13 | `Keywords` | String | คำสำคัญที่เกี่ยวข้อง คั่นด้วยเครื่องหมายจุลภาค |
| 14 | `Topic` | String | สาระ / หัวข้อเนื้อหา |
| 15 | `Subtopic` | String | หัวข้อย่อย |
| 16 | `LearningStandard` | String | มาตรฐานการเรียนรู้ (เช่น `ท 1.1`, `ค 1.1`, `ว 2.1`, `ต 1.1`) |
| 17 | `Indicator` | String | ตัวชี้วัดตามหลักสูตร (เช่น `ป.6/2`, `ม.3/1`) |
| 18 | `Difficulty` | String | ระดับความยากง่าย (`ง่าย`, `ปานกลาง`, `ยาก`) |
| 19 | `Bloom` | String | ระดับพฤติกรรมการเรียนรู้ตาม Bloom's Taxonomy (ความรู้, ความเข้าใจ, การประยุกต์ใช้ ฯลฯ) |
| 20 | `Embedding` | JSON String | Array เวกเตอร์ 768 มิติสำหรับค้นหาแบบ Semantic |
| 21 | `PDF_ID` | String | รหัสไฟล์ PDF ต้นทางใน Google Drive |
| 22 | `PageNumber` | Number | เลขหน้าที่พบข้อสอบในไฟล์ PDF |
| 23 | `BoundingBox` | JSON String | พิกัดสี่เหลี่ยมผืนผ้า `[ymin, xmin, ymax, xmax]` ของภาพข้อสอบ |
| 24 | `DetailedSolution` | String | คำอธิบายเฉลยอย่างละเอียดและวิธีคิด |
| 25 | `SolutionImage` | String | รหัสไฟล์ภาพเฉลย (ถ้ามี) |

### 2) ชีต `Users` (ตารางผู้ใช้งาน)
* `Username` (Primary Key), `Password` (SHA-256 Hash), `Title`, `FirstName`, `LastName`, `Position`, `Workplace` (โรงเรียน/หน่วยงาน), `Role` (`Admin`, `Supervisor`, `Teacher`), `Status` (`Approved`, `Pending`, `Rejected`), `CreatedAt`, `SchoolGroup` (กลุ่มโรงเรียนใน สพป.น่าน 1)

### 3) ชีต `Analytics` (ประวัติการใช้งานระบบ)
* `Timestamp`, `Username`, `Action` (เช่น `LOGIN`, `SEARCH`, `EXPORT_PDF`, `IMPORT_QUESTION`), `Detail`

### 4) ชีต `AI_History` (ประวัติการประมวลผลของ AI)
* `HistoryID`, `Timestamp`, `Type`, `FileName`, `PageNumber`, `DataJSON`

---

## 5. ฟังก์ชันและระบบการทำงานหลัก (Core Features & Modules)

### 5.1 ระบบความปลอดภัยและการจัดการสิทธิ์ (Authentication & Roles)
* ตรวจสอบความปลอดภัยฝั่งเซิร์ฟเวอร์ทุกครั้งเมื่อเรียกใช้งาน RPC
* รหัสผ่านถูกเข้ารหัสด้วย **SHA-256** ก่อนบันทึกลงในฐานข้อมูล
* รองรับระบบ **Session Token** อายุ 24 ชั่วโมง โดยจัดเก็บแคชผ่าน `CacheService`
* การแบ่งสิทธิ์ 3 ระดับ:
  1. **Admin**: สิทธิ์สูงสุด นำเข้าข้อสอบ, ตั้งค่า API Keys, ปรับโครงสร้าง Blueprint, จัดการสมาชิก
  2. **Supervisor** (ศึกษานิเทศก์): สืบค้นข้อสอบ, ดูสถิติการใช้งาน, ตรวจสอบข้อสอบ, จัดชุดข้อสอบ
  3. **Teacher** (ครูผู้สอน): สืบค้นข้อสอบตามตัวชี้วัด, ทดลองทำข้อสอบ, จัดชุดข้อสอบส่งออก PDF

### 5.2 ระบบโครงสร้างผังการสร้างข้อสอบ (Test Blueprint 2569 Engine)
* มีฐานข้อมูลผังข้อสอบฉบับสมบูรณ์ปีการศึกษา 2569 อยู่ใน [`BlueprintMaster.gs`](file:///h:/My%20Drive/ระบบคลังข้อสอบ%20O-NET%20สพป.น่าน1/BlueprintMaster.gs)
* จำแนกสัดส่วนคะแนน รูปแบบข้อสอบ (ปรนัย 4 ตัวเลือก, เลือกตอบเชิงซ้อน, ระบายตัวเลข, เขียนตอบ)
* มีฟังก์ชัน **AI Auto-Alignment** เพื่อตรวจสอบข้อสอบเก่าและปรับรหัสตัวชี้วัดให้ตรงกับโครงสร้างปี 2569 อัตโนมัติ

### 5.3 ระบบประมวลผลไฟล์และ AI Multimodal OCR (Import Engine)
* ใช้ **PDF.js** เรนเดอร์หน้ากระดาษ PDF เป็นภาพความละเอียดสูงบนเบราว์เซอร์
* ผู้ใช้สามารถใช้เมาส์ลาก Bounding Box กำหนดขอบเขตข้อสอบแต่ละข้อได้อย่างแม่นยำ
* ส่งภาพเข้าประมวลผลกับ **Gemini 3.7 / 2.5 / 2.0 Flash Cascade**
* ระบบ **API Key Rotation**: รองรับการใส่คีย์ Gemini หลายคีย์คั่นด้วยจุลภาค `,` เพื่อสลับคีย์อัตโนมัติเมื่อชนขีดจำกัดโควตา (Rate Limits)
* สกัดข้อความและจำแนกข้อมูลออกมาเป็น JSON พร้อมทั้งแปลงเป็น Vector Embedding ในคราวเดียว

### 5.4 ระบบสืบค้นอัจฉริยะและ Vector Search (Search Engine)
1. **Metadata Hard Filtering**: กรองเจาะจงระดับชั้น (ป.6/ม.3), วิชา, ปีการศึกษา, สาระ, ตัวชี้วัด
2. **Item Type Filtering**: กรองเฉพาะข้อสอบปรนัย, ข้อสอบระบายตัวเลข (Grid-in) หรืออัตนัยเขียนตอบ
3. **Keyword Search**: ค้นหาคำที่ปรากฏในโจทย์, ตัวเลือก หรือเฉลย
4. **Semantic Vector Search**: เมื่อพิมพ์คำถามหรือเนื้อหา ระบบจะสร้างเวกเตอร์ของคำค้นหาและนำไปคำนวณ **Cosine Similarity (Dot Product)** กับเวกเตอร์ข้อสอบในคลัง แสดงข้อสอบที่มีความหมายใกล้เคียงที่สุดแม้จะไม่ได้ใช้คำเดียวกัน

### 5.5 ระบบเฉลยละเอียดและวิเคราะห์ข้อสอบ (Solution Viewer & Editor)
* แสดงผลเฉลยละเอียดเป็นขั้นตอน (Step-by-Step Explanation)
* รองรับการแก้ไขเนื้อหาเฉลยและแนบภาพอธิบายเพิ่มเติม
* รองรับข้อสอบทุกรูปแบบ ทั้งแบบฝนคำตอบและข้อสอบคำนวณคณิตศาสตร์

### 5.6 ระบบจัดชุดข้อสอบและส่งออกไฟล์ PDF (Export Engine)
* **Exam Basket**: ครูสามารถคลิกเลือกข้อสอบจากหลายปีและหลายตัวชี้วัดเข้ามาไว้ในตะกร้า
* ตรวจสอบจำนวนข้อและคะแนนรวมแบบเรียลไทม์
* ระบบจะสร้างเอกสาร Google Docs ขึ้นใหม่ กำหนดขนาดหน้ากระดาษ A4 (595.27 x 841.89 pt) และขอบกระดาษ 0.5 นิ้ว
* แทรกหัวข้อสอบ, ชื่อโรงเรียน, ช่องกรอกชื่อ-นามสกุล-เลขที่, คำชี้แจง และเรียงภาพข้อสอบให้อัตโนมัติ
* สร้างหน้าเฉลยคำตอบ (Answer Key) ต่อท้ายข้อสอบ
* แปลงเป็นไฟล์ PDF บันทึกไว้ในโฟลเดอร์ Google Drive `04_Exported_Exams` และสร้างลิงก์ดาวน์โหลดให้ทันที

---

## 6. การตั้งค่าและการติดตั้ง (Installation & Deployment Guide)

### ขั้นตอนที่ 1: การเตรียมโฟลเดอร์ใน Google Drive
ระบบจะสร้างโครงสร้างโฟลเดอร์ให้อัตโนมัติภายใต้ชื่อ `EDNAN1 O-NET BANK`:
* `01_Source_PDFs` (เก็บไฟล์ PDF ข้อสอบต้นฉบับ)
* `02_Page_Images` (เก็บภาพแต่ละหน้าของ PDF)
* `03_Cropped_Questions` (เก็บภาพข้อสอบที่ตัดเป็นรายข้อ)
* `04_Cropped_Solutions` (เก็บภาพเฉลยข้อสอบ)
* `04_Exported_Exams` (เก็บไฟล์ PDF ข้อสอบที่ส่งออก)

### ขั้นตอนที่ 2: การสร้างโปรเจกต์ Google Apps Script
1. เปิด [Google Drive](https://drive.google.com/) สร้างโฟลเดอร์สำหรับโปรเจกต์
2. สร้าง Google Apps Script ใหม่ หรือผูกกับ Google Spreadsheet ที่เตรียมไว้
3. อัปโหลดหรือคัดลอกโค้ดจากไฟล์ `.gs` และ `.html` ทั้งหมดในโปรเจกต์นี้เข้าไป:
   * ไฟล์ Script: `Code.gs`, `DBManager.gs`, `ImportEngine.gs`, `SearchEngine.gs`, `ExportEngine.gs`, `BlueprintMaster.gs`
   * ไฟล์ HTML: `index.html`, `CSS.html`, `LoginView.html`, `SearchView.html`, `AdminView.html`, `SolView.html`, `UserManagementView.html`
   * ไฟล์ Manifest: `appsscript.json`

### ขั้นตอนที่ 3: การตั้งค่าสิทธิ์และการ Deploy เป็น Web App
1. คลิกที่ปุ่ม **Deploy (การทำให้ใช้งานได้)** > **New deployment (การทำให้ใช้งานได้รายการใหม่)**
2. เลือกประเภทเป็น **Web app (เว็บแอป)**
3. กำหนดค่า:
   * **Execute as (ดำเนินการในฐานะ)**: `Me (ฉัน - เจ้าของโปรเจกต์)`
   * **Who has access (ผู้มีสิทธิ์เข้าถึง)**: `Anyone (ทุกคน)`
4. คลิก **Deploy** และอนุมัติสิทธิ์การเข้าถึง Google Drive, Sheets และ Docs
5. คัดลอก **Web app URL** ไปใช้งาน

---

## 7. การตั้งค่า Script Properties

เข้าไปที่เมนู **Project Settings (การตั้งค่าโปรเจกต์)** ในหน้า Google Apps Script เลื่อนลงมาที่หัวข้อ **Script Properties (คุณสมบัติของสคริปต์)** และเพิ่มค่าดังนี้:

| Property Key | ค่าที่ต้องระบุ | ตัวอย่าง / คำอธิบาย |
|---|---|---|
| `GEMINI_API_KEY` | คีย์ API ของ Google Gemini (ใส่ได้หลายคีย์คั่นด้วย `,`) | `AIzaSyD...,AIzaSyB...` (ระบบจะหมุนเวียนคีย์อัตโนมัติ) |

*หมายเหตุ: รหัส Spreadsheet ID ถูกกำหนดไว้ใน `DBManager.gs` คือ `1eCq9WCct8hBbEiX-RuhxR-r5dhDI8IfxkMLi2VUUSCs` หากต้องการใช้ชีตของตนเอง สามารถเปลี่ยนค่าตัวแปร `SPREADSHEET_ID` ในไฟล์ดังกล่าวได้*

---

## 8. คู่มือการเชื่อมต่อและ Push ขึ้น GitHub (GitHub Workflow)

โปรเจกต์นี้ได้รับการตั้งค่า `.gitignore` เพื่อป้องกันการซิงค์ไฟล์เฉพาะของ Windows และไฟล์ลิงก์คลาวด์ของ Google Drive เรียบร้อยแล้ว

### ขั้นตอนการ Push ขึ้น GitHub:

```bash
# 1. ตรวจสอบสถานะไฟล์ในโปรเจกต์
git status

# 2. เพิ่มไฟล์ทั้งหมดเข้าสู่ Staging Area
git add .

# 3. บันทึก Commit เริ่มต้น
git commit -m "feat: initial commit for EDNAN1 O-NET Bank Web Application"

# 4. เพิ่ม Remote Repository (แทนที่ URL ด้วยคลังของคุณบน GitHub)
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPOSITORY_NAME>.git

# 5. สลับไปยัง Branch main
git branch -M main

# 6. Push ซอร์สโค้ดขึ้น GitHub
git push -u origin main
```

*(กรณีใช้ GitHub CLI สามารถสั่ง `gh repo create` เพื่อสร้างคลังข้อสอบบน GitHub และ Push ได้ทันที)*

---

## 👨‍💻 พัฒนาโดย (Credits & Acknowledgements)
* **หน่วยงาน**: สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1 (สพป.น่าน เขต 1)
* **กลุ่มเป้าหมาย**: คณะครู บุคลากรทางการศึกษา และนักเรียนในสังกัด สพป.น่าน เขต 1
* **มาตรฐานอ้างอิง**: สถาบันทดสอบทางการศึกษาแห่งชาติ (องค์การมหาชน) - สทศ. (NIETS)
