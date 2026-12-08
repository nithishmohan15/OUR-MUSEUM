const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
app.get('/', (req, res) => res.send('Museum server is running 💗'));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' }, maxHttpBufferSize: 30e6 });

// Live connections only, in memory. Nothing is written to disk.
const rooms = {};

io.on('connection', socket => {
  socket.on('join', ({ room, code, name, gender }, cb) => {
    if (!room || !code || !name) return cb && cb({ ok: false, error: 'Please fill in all fields' });
    if (!rooms[room]) rooms[room] = { code, players: {} };
    const r = rooms[room];
    if (r.code !== code) return cb && cb({ ok: false, error: 'Wrong secret code' });
    if (Object.keys(r.players).length >= 2) return cb && cb({ ok: false, error: 'This room is full' });

    socket.join(room);
    socket.data.room = room;
    r.players[socket.id] = { name: String(name).slice(0, 20), gender: gender === 'female' ? 'female' : 'male' };
    socket.to(room).emit('partner-joined', r.players[socket.id]);
    cb && cb({ ok: true, players: r.players });
  });

  socket.on('state', s => {
    const room = socket.data.room;
    if (!room) return;
    socket.to(room).emit('state', {
      x: +s.x || 0,
      z: +s.z || 0,
      ry: +s.ry || 0,
      sit: !!s.sit,
      moving: !!s.moving,
      emote: typeof s.emote === 'string' ? s.emote.slice(0, 12) : null
    });
  });

  socket.on('emote', e => { const room = socket.data.room; if (room) socket.to(room).emit('emote', e); });
  socket.on('setup', d => { const room = socket.data.room; if (room) socket.to(room).emit('setup', d); });
  socket.on('setup-request', () => { const room = socket.data.room; if (room) socket.to(room).emit('setup-request'); });

  socket.on('disconnect', () => {
    const room = socket.data.room;
    if (!room || !rooms[room]) return;
    delete rooms[room].players[socket.id];
    socket.to(room).emit('partner-left');
    if (Object.keys(rooms[room].players).length === 0) delete rooms[room];
  });
});

server.listen(process.env.PORT || 3000, () => console.log('Museum server running'));
