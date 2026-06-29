const express = require('express');
const multer = require('multer');
const ImageKit = require('imagekit');
const dotenv = require('dotenv');
const axios = require('axios');
const { cloudinary } = require('../config/cloudinary');
const LongToken = require('../models/LongToken');
dotenv.config();

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// --- CLOUDINARY CONFIGURATION FOR SAAS PRODUCT IMAGES ---
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

const productStorage = new (require('multer-storage-cloudinary').CloudinaryStorage)({
    cloudinary,
    params: {
        folder: 'instaxbot_product_catalog',
        allowed_formats: ['jpg', 'png', 'jpeg', 'webp'],
    },
});
const uploadProduct = multer({ storage: productStorage });
// ---------------------------------------------------------

const imagekit = new ImageKit({
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT
});

async function sendNewMessage(message, tenentId, type) {
    try {
        const messageData = {
            senderId: message.senderId,
            recipientId: message.recipientId,
            carouselData: message.carouselData || null,
            message: message.message || "",
            audioUrl: message.audioUrl || null,
            transcription: message.transcription || null,
            response: message.response || "",
            messageid: message.messageid || null,
            Timestamp: message.Timestamp,
            tenentId: message.tenentId,
            messageType: type || "text"
        };
        console.log("Formatted message data for WebSocket:", messageData);

        if (type === "carousel" && (!messageData.carouselData || !messageData.carouselData.products)) {
            console.error("Missing carousel data in message:", messageData);
        }
        console.log(`Connected WebSocket Clients: ${clients.size}`);

        let sent = false;
        clients.forEach((ws, clientId) => {
            console.log(`Checking client ${clientId}...`);
            if (clientId.startsWith(tenentId) && ws.readyState === WebSocket.OPEN) {
                console.log(`Sending 'new_message' WebSocket message to client ${clientId}`);
                ws.send(JSON.stringify({
                    type: 'new_message',
                    tenentId: message.tenentId,
                    message: messageData
                }), (err) => {
                    if (err) {
                        console.error(`Error sending message to client ${clientId}:`, err);
                    } else {
                        console.log(`Message successfully sent to client ${clientId}`);
                        sent = true;
                    }
                });
            } else {
                console.log(`Skipping client ${clientId}: WebSocket not open or doesn't match tenant.`);
            }
        });

        if (!sent) {
            console.warn(`No clients received 'new_message' WebSocket message. Clients may not be connected.`);
        }

        if (!processedMessagesapp.has(message._id)) {
            processedMessagesapp.add(message._id);
            setTimeout(() => {
                processedMessagesapp.delete(message._id);
            }, 60000);
        }

    } catch (error) {
        console.error('Error sending new message notification:', error);
    }
}

// ✅ POST /api/uploadmedia/product-image
router.post('/product-image', uploadProduct.single('image'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        console.log('✅ Product image uploaded:', req.file.path);
        res.json({ success: true, imageUrl: req.file.path });
    } catch (error) {
        console.error('❌ Cloudinary upload error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ✅ POST /api/uploadmedia/image
router.post('/image', upload.single('image'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }
        const senderId = req.body.senderId;
        const tenentId = req.body.tenentId;
        console.log("senderId for uploadmedia", senderId, tenentId);
        let userAccessToken;
        let igId;

        const response = await imagekit.upload({
            file: req.file.buffer.toString('base64'),
            fileName: req.file.originalname,
            folder: `/uploads/${tenentId}/images`
        });

        const imageUrl = response.url;
        const latestToken = await LongToken.findOne({ tenentId: tenentId }).sort({ createdAt: -1 }).limit(1);
        if (latestToken) {
            console.log('Latest token retrieved for Profile_information:', latestToken);
            userAccessToken = latestToken.userAccessToken;
            igId = latestToken.Instagramid;
        }

        await sendInstagramImageMessage(igId, userAccessToken, senderId, imageUrl);

        try {
            const savedImage = {
                senderId: senderId,
                recipientId: igId,
                response: imageUrl,
                tenentId
            };
            console.log("Image message saved:", savedImage);
            const type = "image";
            await sendNewMessage(savedImage, tenentId, type);
        } catch (error) {
            console.error("Error occurred while saving and sending image message:", error);
        }

        res.json({ imageUrl: response.url });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ✅ POST /api/uploadmedia/video
router.post('/video', upload.single('video'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const senderId = req.body.senderId;
        const tenentId = req.body.tenentId;
        console.log("senderId for uploadmedia", senderId, tenentId);
        let userAccessToken;
        let igId;

        const response = await imagekit.upload({
            file: req.file.buffer.toString('base64'),
            fileName: req.file.originalname,
            folder: `/uploads/${tenentId}/video`
        });

        const videoUrl = response.url;
        const latestToken = await LongToken.findOne({ tenentId: tenentId }).sort({ createdAt: -1 }).limit(1);
        if (latestToken) {
            console.log('Latest token retrieved for Profile_information:', latestToken);
            userAccessToken = latestToken.userAccessToken;
            igId = latestToken.Instagramid;
        }

        await sendInstagramVideoMessage(igId, userAccessToken, senderId, videoUrl);
        res.json({ videoUrl: response.url });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ✅ POST /api/uploadmedia/audio
router.post('/audio', upload.single('audio'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const senderId = req.body.senderId;
        const tenentId = req.body.tenentId;
        const transcription = req.body.transcription || '';
        console.log("senderId for uploadmedia/audio", senderId, tenentId);

        let userAccessToken;
        let igId;

        const response = await imagekit.upload({
            file: req.file.buffer.toString('base64'),
            fileName: req.file.originalname,
            folder: `/uploads/${tenentId}/audio`
        });

        const audioUrl = response.url;
        const latestToken = await LongToken.findOne({ tenentId: tenentId }).sort({ createdAt: -1 }).limit(1);
        if (latestToken) {
            console.log('Latest token retrieved for audio upload:', latestToken);
            userAccessToken = latestToken.userAccessToken;
            igId = latestToken.Instagramid;
        }

        await sendInstagramAudioMessage(igId, userAccessToken, senderId, audioUrl, transcription);

        res.json({
            audioUrl: response.url,
            transcription: transcription
        });
    } catch (error) {
        console.error('Error uploading audio:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- Helper Functions ---

async function sendInstagramAudioMessage(igId, userAccessToken, recipientId, audioUrl) {
    const url = `https://graph.instagram.com/v22.0/${igId}/messages`;
    const data = {
        recipient: { id: recipientId },
        message: {
            attachment: {
                type: "audio",
                payload: { url: audioUrl, is_reusable: true }
            }
        }
    };

    let retries = 3;
    let delay = 1000;
    while (retries > 0) {
        try {
            const response = await axios.post(url, data, {
                headers: { 'Authorization': `Bearer ${userAccessToken}`, 'Content-Type': 'application/json' }
            });
            console.log('Audio message sent successfully', response.data);
            return response.data;
        } catch (error) {
            retries--;
            if (retries === 0) throw error;
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
        }
    }
}

async function sendInstagramImageMessage(igId, userAccessToken, recipientId, imageUrl) {
    const url = `https://graph.instagram.com/v22.0/${igId}/messages`;
    const data = {
        recipient: { id: recipientId },
        message: {
            attachment: {
                type: "image",
                payload: { url: imageUrl }
            }
        }
    };

    let retries = 3;
    let delay = 1000;
    while (retries > 0) {
        try {
            const response = await axios.post(url, data, {
                headers: { 'Authorization': `Bearer ${userAccessToken}`, 'Content-Type': 'application/json' }
            });
            console.log('Image message sent successfully', response.data);
            return response.data;
        } catch (error) {
            retries--;
            if (retries === 0) throw error;
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
        }
    }
}

async function sendInstagramVideoMessage(igId, userAccessToken, recipientId, videoUrl) {
    const url = `https://graph.instagram.com/v22.0/${igId}/messages`;
    const data = {
        recipient: { id: recipientId },
        message: {
            attachment: {
                type: "video",
                payload: { url: videoUrl }
            }
        }
    };

    let retries = 3;
    let delay = 1000;
    while (retries > 0) {
        try {
            const response = await axios.post(url, data, {
                headers: { 'Authorization': `Bearer ${userAccessToken}`, 'Content-Type': 'application/json' }
            });
            console.log('Video message sent successfully', response.data);
            return response.data;
        } catch (error) {
            retries--;
            if (retries === 0) throw error;
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
        }
    }
}

module.exports = router;
