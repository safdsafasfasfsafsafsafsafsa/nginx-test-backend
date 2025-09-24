require("dotenv").config();
const {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const express = require("express");
const multer = require("multer");
const multerS3 = require("multer-s3");
const app = express();
const cors = require("cors"); // CORS 허용을 위해 추가
const port = 80;
// 실전에선 3000 포트

app.use(cors()); // CORS 미들웨어 사용

// S3 이미지 버킷 연결
const s3 = new S3Client({
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
  region: process.env.AWS_REGION,
});

// 파일 업로드
const upload = multer({
  storage: multerS3({
    s3: s3,
    bucket: process.env.AWS_S3_IMAGE_BUCKET,
    key: function (req, file, cb) {
      cb(null, file.originalname);
    },
  }),
});

// -------------------------------------
app.get("/", (req, res) => {
  res.send(`server is running`);
});

// 이미지 목록을 반환하는 API 엔드포인트
app.get("/images", async (req, res) => {
  try {
    const bucketName = process.env.AWS_S3_IMAGE_BUCKET;
    if (!bucketName) {
      return res.status(500).send("S3 bucket name is not set.");
    }

    // 1. S3 버킷의 모든 객체(파일) 키 가져오기
    const listCommand = new ListObjectsV2Command({
      Bucket: bucketName,
    });
    const listResponse = await s3.send(listCommand);

    const keys = listResponse.Contents
      ? listResponse.Contents.map((obj) => obj.Key)
      : [];

    // 2. 각 객체 키에 대한 임시 Presigned URL 생성
    const presignedUrls = await Promise.all(
      keys.map((key) => {
        const getCommand = new GetObjectCommand({
          Bucket: bucketName,
          Key: key,
        });
        // Presigned URL 유효기간을 1시간으로 설정
        return getSignedUrl(s3, getCommand, { expiresIn: 3600 });
      })
    );

    res.json(presignedUrls);
  } catch (error) {
    console.error("Error fetching images from S3:", error);
    res.status(500).send("Failed to fetch images.");
  }
});

// 외부에서 이미지 업로드
app.post("/upload", upload.array("photos"), (req, res) => {
  res.send(req.files);
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
