import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { v4 as uuidv4, validate } from 'uuid';
import { Toaster, toast } from 'react-hot-toast';
import './JoinRoom.css'

export default function JoinRoom() {
    const navigate = useNavigate()
    const [roomId, setRoomId] = useState(() => "")
    const [username, setUsername] = useState(() => "")

    function handleRoomSubmit(e) {
        e.preventDefault()
        if (!validate(roomId)) {
            toast.error("Incorrect room ID")
            return
        }
        if (username.trim().length < 3) {
            toast.error("Username must be at least 3 characters long");
            return;
        }
        username && navigate(`/room/${roomId}`, { state: { username } })
    }

    function createRoomId(e) {
        try {
            setRoomId(uuidv4())
            toast.success("Room created")
        } catch (exp) {
            console.error(exp)
        }
    }

    return (
        <div className="joinBoxWrapper">
            <form className="joinBox" onSubmit={handleRoomSubmit}>
                <div className="joinBoxTitleWrap">
                    <p className="joinBoxEyebrow">CollabCode</p>
                    <h1 className="joinBoxTitle">Join a live coding room</h1>
                    <p className="joinBoxSubtitle">Paste your invitation code and start collaborating instantly.</p>
                </div>

                <div className="joinBoxInputWrapper">
                    <label htmlFor="roomIdInput" className="sr-only">Room ID</label>
                    <input
                        className="joinBoxInput"
                        id="roomIdInput"
                        type="text"
                        placeholder="Enter room ID"
                        required
                        onChange={(e) => { setRoomId(e.target.value) }}
                        value={roomId}
                        autoSave="off"
                        autoComplete="off"
                        aria-describedby="roomIdWarning"
                        aria-invalid={!roomId}
                    />
                    <label id="roomIdWarning" htmlFor="roomIdInput" className="joinBoxWarning">{roomId ? '' : "Room ID required"}</label>
                </div>

                <div className="joinBoxInputWrapper">
                    <label htmlFor="usernameInput" className="sr-only">Username</label>
                    <input
                        className="joinBoxInput"
                        id="usernameInput"
                        type="text"
                        placeholder="Enter Guest Username"
                        required
                        value={username}
                        onChange={e => { setUsername(e.target.value) }}
                        autoSave="off"
                        autoComplete="off"
                        aria-describedby="usernameWarning"
                        aria-invalid={!username}
                    />
                    <label id="usernameWarning" htmlFor="usernameInput" className="joinBoxWarning">{username ? '' : "username required"}</label>
                </div>

                <button className="joinBoxBtn" type="submit" aria-label="Join room">Join</button>
                <p className="joinBoxFooter">Don&apos;t have an invite code? Create your <span
                    className="joinBoxLink"
                    onClick={createRoomId}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            createRoomId();
                        }
                    }}
                >own room</span></p>
            </form>
            <Toaster
                position="top-center"
                gutter={10}
                containerStyle={{ top: 18 }}
                toastOptions={{
                    duration: 2200,
                    style: {
                        border: "1px solid #d8dfe8",
                        borderRadius: "12px",
                        background: "#ffffff",
                        color: "#121826",
                        boxShadow: "0 12px 28px rgba(18, 24, 38, 0.14)",
                    },
                }}
            />
        </div>
    )
}
