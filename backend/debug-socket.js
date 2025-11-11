const io = require('socket.io-client');
const jwt = require('jsonwebtoken');

// Create a test JWT token
const testPayload = {
  userId: '507f1f77bcf86cd799439011', // Test user ID
  email: 'test@example.com'
};

const testToken = jwt.sign(testPayload, 'your-development-jwt-secret-key-change-in-production', { expiresIn: '1h' });

console.log('Test token generated:', testToken);

// Connect to socket with test token
const socket = io('http://192.168.1.4:3000', {
  auth: {
    token: testToken
  }
});

socket.on('connect', () => {
  console.log('✅ Socket connected successfully!');
});

socket.on('connect_error', (error) => {
  console.error('❌ Socket connection error:', error.message);
});

socket.on('disconnect', (reason) => {
  console.log('🔌 Socket disconnected:', reason);
});

// Keep script running
setTimeout(() => {
  console.log('Closing connection...');
  socket.close();
}, 5000);