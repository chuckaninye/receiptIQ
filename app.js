require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');
const { readFileSync } = require('fs');

const app = express();
const port = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const client = new GoogleGenAI({});

const storage = multer.diskStorage({
	destination: function (req, file, cb) {
		cb(null, './images');
	},
	filename: function (req, file, cb) {
		cb(null, Date.now() + '-' + file.originalname);
	},
});

const fileFilter = function (req, file, cb) {
	const allowedMimes = [
		'image/png',
		'image/jpeg',
		'image/webp',
		'image/heic',
		'image/heif',
	];
	const allowedExts = /png|jpeg|jpg|webp|heic|hif|heif/;

	const mimetype = allowedMimes.includes(file.mimetype);
	const extname = allowedExts.test(
		path.extname(file.originalname).toLowerCase(),
	);

	if (mimetype && extname) {
		return cb(null, true);
	}

	cb(
		new Error(`Invalid file type. Only ${allowedMimes.join(', ')} are allowed`),
	);
};

const upload = multer({
	storage,
	fileFilter,
	limits: { fileSize: 5 * 1024 * 1024 }, // Limit files to 5MB
});

app.post('/upload', upload.array('receipt', 5), async (req, res) => {
	if (!req.files) {
		return res.status(400).json({ error: 'No file uploaded' });
	}

	res.json({
		message: 'File(s) uploaded and validated successfully',
		files: req.files,
	});

	for (let file of req.files) {
		const base64ImageFile = readFileSync(file.path, {
			encoding: 'base64'
		})
		
		const interaction = await client.interactions.create({
			model: 'gemini-3.5-flash',
			input: [
				{type: 'text', text: 'Caption this image.'},
				{
					type: "image",
					data: base64ImageFile,
					mime_type: file.mimetype
				}
			]
		})
		console.log(interaction.output_text)
	}
});

app.listen(port, () => {
	console.log(`Server is running on http://localhost:${port}`);
});
