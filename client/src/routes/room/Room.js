// client/src/routes/room/Room.js

import { useEffect, useState } from "react";
import AceEditor from "react-ace";
import { Toaster, toast } from 'react-hot-toast';
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { generateColor } from "../../utils";
import './Room.css'
import axios from 'axios';
import Chat from "../../components/Chat";

// Import Ace editor modes and themes
import "ace-builds/src-noconflict/mode-javascript";
import "ace-builds/src-noconflict/mode-typescript";
import "ace-builds/src-noconflict/mode-python";
import "ace-builds/src-noconflict/mode-java";
import "ace-builds/src-noconflict/mode-yaml";
import "ace-builds/src-noconflict/mode-golang";
import "ace-builds/src-noconflict/mode-c_cpp";
import "ace-builds/src-noconflict/mode-html";
import "ace-builds/src-noconflict/mode-css";

import "ace-builds/src-noconflict/keybinding-emacs";
import "ace-builds/src-noconflict/keybinding-vim";

import "ace-builds/src-noconflict/theme-monokai";
import "ace-builds/src-noconflict/ext-language_tools";
import "ace-builds/src-noconflict/ext-searchbox";

export default function Room({ socket }) {
  const navigate = useNavigate();
  const { roomId } = useParams();
  const location = useLocation();
  const [fetchedUsers, setFetchedUsers] = useState([]);
  const [fetchedCode, setFetchedCode] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [codeKeybinding, setCodeKeybinding] = useState(undefined);
  const [output, setOutput] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [isChatVisible, setIsChatVisible] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);

  const languagesAvailable = ["javascript", "java", "c_cpp", "python", "typescript", "golang", "yaml", "html"];
  const codeKeybindingsAvailable = ["default", "emacs", "vim"];
  const apiBaseUrl = process.env.REACT_APP_API_BASE_URL || (process.env.NODE_ENV === "development" ? "http://localhost:5001" : "");
  const executeUrl = `${apiBaseUrl}/api/execute`;
  
  const username = location.state?.username;
  const hasOutput = output && output.trim().length > 0;

  function onChange(newValue) {
    setFetchedCode(newValue);
    socket.emit("update code", { roomId, code: newValue });
    if (username) {
      socket.emit("typing", { roomId, username });
    }
  }
  
  function handleLanguageChange(e) {
    setLanguage(e.target.value);
    socket.emit("update language", { roomId, languageUsed: e.target.value });
  }

  function handleCodeKeybindingChange(e) {
    setCodeKeybinding(e.target.value === "default" ? undefined : e.target.value);
  }

  function handleLeave() {
    navigate("/", { replace: true, state: {} });
  }

  function copyToClipboard(text) {
    try {
      navigator.clipboard.writeText(text);
      toast.success('Room ID copied');
    } catch (exp) {
      console.error(exp);
    }
  }

  const handleRunCode = async () => {
    setIsRunning(true);
    try {
      const response = await axios.post(executeUrl, {
        language,
        code: fetchedCode
      });

      const { stdout, stderr, compile_output, message, status } = response.data;
      const decode = (value) => {
        if (!value) return "";
        try {
          return atob(value);
        } catch (e) {
          return value;
        }
      };

      if (status.id === 3) { // Accepted
        setOutput(decode(stdout));
      } else if (status.id === 6) { // Compilation Error
        setOutput(decode(compile_output));
      } else if (status.id === 5) { // Time Limit Exceeded
        setOutput("Time Limit Exceeded");
      } else {
        setOutput(decode(stderr) || decode(message));
      }
    } catch (error) {
      const backendError = error?.response?.data?.error;
      const finalError = backendError || "Something went wrong with code execution.";
      setOutput(finalError);
      toast.error(finalError);
    } finally {
      setIsRunning(false);
    }
  };

  useEffect(() => {
    if (!socket) return;
    const typingTimeouts = new Map();

    socket.on("updating client list", ({ userslist }) => {
      setFetchedUsers(userslist);
    });

    socket.on("on language change", ({ languageUsed }) => {
      setLanguage(languageUsed);
    });

    socket.on("on code change", ({ code }) => {
      setFetchedCode(code);
    });

    socket.on("new member joined", ({ username }) => {
      toast.success(`${username} joined`);
    });

    socket.on("member left", ({ username }) => {
      toast.error(`${username} left`);
    });

    socket.on("user typing", ({ username: typingUser }) => {
      setTypingUsers((prev) => {
        if (prev.includes(typingUser)) return prev;
        return [...prev, typingUser];
      });

      const existingTimeout = typingTimeouts.get(typingUser);
      if (existingTimeout) {
        clearTimeout(existingTimeout);
      }

      const timeoutId = setTimeout(() => {
        setTypingUsers((prev) => prev.filter((each) => each !== typingUser));
        typingTimeouts.delete(typingUser);
      }, 1200);
      typingTimeouts.set(typingUser, timeoutId);
    });

    const handlePopState = (e) => {
      const eventStateObj = e.state;
      if (!eventStateObj?.usr?.username) {
        socket.disconnect();
      }
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      socket.off("updating client list");
      socket.off("on language change");
      socket.off("on code change");
      socket.off("new member joined");
      socket.off("member left");
      socket.off("user typing");
      typingTimeouts.forEach((timeoutId) => clearTimeout(timeoutId));
    };
  }, [socket]);

  return (
    <div className="room">
      <aside className="roomSidebar" aria-label="Room controls">
        <div className="roomSidebarUsersWrapper">
          <div className="languageFieldWrapper">
            <select className="languageField" name="language" id="language" value={language} onChange={handleLanguageChange} aria-label="Select language">
              {languagesAvailable.map(eachLanguage => (
                <option key={eachLanguage} value={eachLanguage}>{eachLanguage}</option>
              ))}
            </select>
          </div>
          <div className="languageFieldWrapper">
            <select className="languageField" name="codeKeybinding" id="codeKeybinding" value={codeKeybinding} onChange={handleCodeKeybindingChange} aria-label="Select keyboard mode">
              {codeKeybindingsAvailable.map(eachKeybinding => (
                <option key={eachKeybinding} value={eachKeybinding}>{eachKeybinding}</option>
              ))}
            </select>
          </div>
          <div className="roomIdPill">Room: <span>{roomId}</span></div>
          <p className="roomSectionTitle">Connected Users</p>
          <div className="roomSidebarUsers" role="list" aria-label="Connected users">
            {fetchedUsers.length > 0 ? (
              fetchedUsers.map((each) => (
                <div key={each} className="roomSidebarUsersEach" role="listitem">
                  <div className="roomSidebarUsersEachAvatar" style={{ backgroundColor: `${generateColor(each)}` }}>{each.slice(0, 2).toUpperCase()}</div>
                  <div className="roomSidebarUsersEachName">{each}</div>
                  {typingUsers.includes(each) && (
                    <span className="typing-indicator" aria-label={`${each} is typing`}>
                      <span className="typing-dot"></span>
                      <span className="typing-dot"></span>
                      <span className="typing-dot"></span>
                    </span>
                  )}
                </div>
              ))
            ) : (
              <div className="usersEmptyState">Waiting for collaborators...</div>
            )}
          </div>
        </div>
        <button className="roomSidebarCopyBtn roomBtnPrimary" onClick={handleRunCode} disabled={isRunning} aria-label="Run code">
          {isRunning ? 'Running...' : 'Run Code'}
        </button>
        <button className="roomSidebarCopyBtn roomBtnSecondary" onClick={() => { copyToClipboard(roomId) }} aria-label="Copy room id">Copy Room id</button>
        <button
          className="roomSidebarBtn roomBtnGhost"
          onClick={() => setIsChatVisible(!isChatVisible)}
          aria-label={isChatVisible ? "Hide chat" : "Show chat"}
          aria-expanded={isChatVisible}
          aria-controls="room-chat-panel"
        >
          {isChatVisible ? "Hide Chat" : "Show Chat"}
        </button>
        <button className="roomSidebarBtn roomBtnDanger" onClick={handleLeave} aria-label="Leave room">Leave</button>
      </aside>
      <main className="editor-container" aria-label="Code editor and output">
        <AceEditor
          placeholder="Write your code here."
          className="roomCodeEditor"
          mode={language}
          keyboardHandler={codeKeybinding}
          theme="monokai"
          name="collabEditor"
          width="auto"
          height="auto"
          value={fetchedCode}
          onChange={onChange}
          aria-label="Code editor"
          fontSize={15}
          showPrintMargin={true}
          showGutter={true}
          highlightActiveLine={true}
          enableLiveAutocompletion={true}
          enableBasicAutocompletion={false}
          enableSnippets={false}
          wrapEnabled={true}
          tabSize={2}
          editorProps={{
            $blockScrolling: true
          }}
        />
        <section className="output-panel" aria-labelledby="output-title">
          <h3 id="output-title">Output:</h3>
          <pre className={hasOutput ? "" : "output-empty"} role="status" aria-live="polite" tabIndex={0}>
            {hasOutput ? output : "Run your code to see output, errors, or compile logs here."}
          </pre>
        </section>
      </main>
      {isChatVisible && (
        <Chat socket={socket} username={username} roomId={roomId} />
      )}
      <Toaster
        position="top-right"
        gutter={10}
        containerStyle={{ top: 16, right: 16 }}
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
