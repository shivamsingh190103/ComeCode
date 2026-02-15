// client/src/components/Chat.js
import React, { useState, useEffect, useRef } from 'react';
import './Chat.css';

const Chat = ({ socket, username, roomId }) => {
    const [message, setMessage] = useState('');
    const [messages, setMessages] = useState([]);
    const messagesRef = useRef(null);

    useEffect(() => {
        socket.on('receive message', (data) => {
            setMessages((prevMessages) => [...prevMessages, data]);
        });

        return () => {
            socket.off('receive message');
        };
    }, [socket]);

    useEffect(() => {
        if (messagesRef.current) {
            messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
        }
    }, [messages]);

    const handleSendMessage = (e) => {
        e.preventDefault();
        if (message.trim()) {
            setMessages((prevMessages) => [...prevMessages, { message, username }]);
            socket.emit('send message', { roomId, message, username });
            setMessage('');
        }
    };

    return (
        <section id="room-chat-panel" className="chat-container" aria-labelledby="chat-title">
            <h2 id="chat-title" className="sr-only">Room chat</h2>
            <div className="chat-messages" ref={messagesRef} role="log" aria-live="polite" aria-relevant="additions text">
                {messages.length > 0 ? (
                    messages.map((msg, index) => (
                        <div key={index} className={`message ${msg.username === username ? 'my-message' : ''}`} role="article" aria-label={`${msg.username} says ${msg.message}`}>
                            <strong>{msg.username}:</strong> {msg.message}
                        </div>
                    ))
                ) : (
                    <div className="chat-empty-state">No messages yet. Start the conversation.</div>
                )}
            </div>
            <form onSubmit={handleSendMessage} className="chat-form" aria-label="Send chat message">
                <label htmlFor="chat-message-input" className="sr-only">Message</label>
                <input
                    id="chat-message-input"
                    type="text"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Type a message..."
                    aria-label="Type a message"
                />
                <button type="submit" disabled={!message.trim()} aria-label="Send message">Send</button>
            </form>
        </section>
    );
};

export default Chat;
