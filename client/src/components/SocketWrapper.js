import React, { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";

function addPropsToReactElement(element, props) {
    if (React.isValidElement(element)) {
        return React.cloneElement(element, props)
    }
    return element
}

function addPropsToChildren(children, props) {
    if (!Array.isArray(children)) {
        return addPropsToReactElement(children, props)
    }
    return children.map(childElement =>
        addPropsToReactElement(childElement, props)
    )
}

export default function SocketWrapper({ children }) {
    const location = useLocation()
    const navigate = useNavigate()
    const { roomId } = useParams()
    const [socket, setSocket] = useState(null)
    const username = location.state?.username?.trim()
    const websocketUrl = process.env.REACT_APP_WEB_SOCKET_URL || "http://localhost:5001"

    useEffect(() => {
        if (!username) {
            navigate("/", { replace: true })
            toast.error("No username provided")
            return
        }

        const socketConnection = io(websocketUrl, {
            autoConnect: false,
            transports: ["websocket", "polling"],
            withCredentials: true,
            reconnection: true,
            reconnectionAttempts: 20,
            reconnectionDelay: 500,
            reconnectionDelayMax: 5000,
            randomizationFactor: 0.5,
            timeout: 20000,
        })
        const joinCurrentRoom = () => {
            socketConnection.emit("when a user joins", { roomId, username })
        }

        socketConnection.on("connect", joinCurrentRoom)
        socketConnection.on("connect_error", (error) => {
            console.error("Socket connection error:", error.message)
        })
        socketConnection.connect()
        setSocket(socketConnection)

        return () => {
            socketConnection.off("connect", joinCurrentRoom)
            socketConnection.emit("leave room", { roomId })
            socketConnection.disconnect()
            setSocket(null)
        }
    }, [navigate, roomId, username, websocketUrl])

    if (!username) {
        return (
            <div className="room">
                <h2>No username provided. Please use the form to join a room.</h2>
            </div>
        )
    }

    if (!socket) {
        return null
    }

    return <div>{addPropsToChildren(children, { socket })}</div>
}
