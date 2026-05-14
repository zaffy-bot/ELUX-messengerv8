const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

const uploadDir = './uploads';
const historyFile = './chat_history.json';
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
app.use('/uploads', express.static('uploads'));

let chatHistory = fs.existsSync(historyFile) ? JSON.parse(fs.readFileSync(historyFile)) : [];

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const storage = multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

// Multi-Platform Support
app.post('/upload', upload.single('file'), (req, res) => {
    if(req.file) res.json({ url: `http://localhost:3000/uploads/${req.file.filename}`, name: req.file.originalname });
});

let onlineMembers = {};
let currentAdmin = null; // Pehla banda yahan save hoga

io.on('connection', (socket) => {
    socket.emit('load_history', chatHistory);

    socket.on('join_network', (name) => {
        onlineMembers[socket.id] = name;
        
        // Admin Logic: Agar koi admin nahi hai, toh ye banda admin ban gaya
        if (!currentAdmin) {
            currentAdmin = name;
            console.log(`System: ${name} is now the Admin.`);
        }
        
        io.emit('update_members', { 
            list: Object.values(onlineMembers), 
            admin: currentAdmin 
        });
    });

    socket.on('send_msg', (data) => {
        // Admin Command: /clear (Sirf pehla banda hi kar sakega)
        if (data.text === '/clear' && data.sender === currentAdmin) {
            chatHistory = [];
            fs.writeFileSync(historyFile, JSON.stringify(chatHistory));
            return io.emit('clear_chat');
        }
        
        chatHistory.push(data);
        if(chatHistory.length > 200) chatHistory.shift();
        fs.writeFileSync(historyFile, JSON.stringify(chatHistory));
        io.emit('render_msg', data);
    });

    socket.on('typing', (data) => socket.broadcast.emit('display_typing', data));

    socket.on('disconnect', () => {
        delete onlineMembers[socket.id];
        // Note: Admin tabhi change hoga jab server restart ho, taake security bani rahe
        io.emit('update_members', { list: Object.values(onlineMembers), admin: currentAdmin });
    });
});

// Port 3000 par listen kar raha hai (Android/iPhone dono connect ho sakenge local network pr)
server.listen(3000, '0.0.0.0', () => console.log('✅ ELUX Global Kernel V8: Online'));
