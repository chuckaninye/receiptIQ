require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');
const { readFileSync } = require('fs');
const z = require('zod');
const { type } = require('os');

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

const receiptJsonSchema = {
	type: 'object',
	properties: {
		merchantName: {
			type: 'string',
			description: 'The name of the merchant listed on receipt',
		},
		totalAmount: {
			tyep: 'number',
			description: 'The total cost listed on receipt',
		},
		date: {
			type: 'string',
			description: 'Optional date listed on receipt formatted as YYYY-MM-DD',
		},
		items: {
			type: 'array',
			item: {
				type: 'object',
				properties: {
					description: { type: 'string' },
					price: { type: 'number' },
				},
				description: 'Individual item listed on receipt',
			},
			description: 'List of each item listed on receipt ',
		},
	},
	required: ['merchantName', 'totalAmount', 'items'],
};

const receiptSchema = z.fromJSONSchema(receiptJsonSchema);

const prompt = `Extract the transactional data from this receipt image. 
	Identify the merchant, the total amount paid, the transaction date, and the individual line items.
	Apply the following parsing rules:
	- Format the 'date' strictly as 'YYYY-MM-DD'. If no date is found, return null.
	- Strip all currency symbols (like $, €, £) and return monetary values strictly as floating-point numbers.
	- For the 'items' list, extract both the item description and its corresponding unit or line price.`;

app.post('/upload', upload.array('receipt', 5), async (req, res) => {
	if (!req.files) {
		return res.status(400).json({ error: 'No file uploaded' });
	}

	res.json({
		message: 'File(s) uploaded and validated successfully',
		files: req.files,
	});

	const tasks = req.files.map(async (file) => {
		const base64ImageFile = readFileSync(file.path, {
			encoding: 'base64',
		});

		const interaction = await client.interactions.create({
			model: 'gemini-3.5-flash',
			input: [
				{ type: 'text', text: prompt },
				{
					type: 'image',
					data: base64ImageFile,
					mime_type: file.mimetype,
				},
			],
			response_format: {
				type: 'text',
				mime_type: 'application/json',
				schema: receiptJsonSchema,
			},
		});

		try {
			return receiptSchema.parse(JSON.parse(interaction.output_text));
		} catch (error) {
			console.log(error);
			return null;
		}
	});

	const receipts = await Promise.all(tasks);
	console.log(JSON.stringify(receipts, null, 2));
});

app.listen(port, () => {
	console.log(`Server is running on http://localhost:${port}`);
});
