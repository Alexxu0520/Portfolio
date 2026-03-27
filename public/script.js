// -----------------------------
// Skills Quiz Code
// -----------------------------
const skills = ["HTML", "CSS", "JavaScript"];

function greetUser(name) {
  const greetingEl = document.getElementById("greeting");
  if (!greetingEl) return;

  if (!name) {
    greetingEl.textContent = "Please enter your name to start the quiz.";
    return;
  }

  greetingEl.textContent = `Hello, ${name}! Welcome to the Skills Quiz.`;
}

function checkAge(age) {
  const ageEl = document.getElementById("age-check");
  if (!ageEl) return;

  if (Number.isNaN(age)) {
    ageEl.textContent = "Please enter a valid age.";
    return;
  }

  if (age < 5) {
    ageEl.textContent = "You're too young to take this quiz (must be 5+).";
  } else {
    ageEl.textContent = "Great! You’re old enough to take the quiz.";
  }
}

function displaySkills() {
  const skillsEl = document.getElementById("skills-list");
  if (!skillsEl) return;

  let output = "Skills: ";
  for (let i = 0; i < skills.length; i++) {
    output += `${i === 0 ? "" : " | "}${skills[i]}`;
  }

  skillsEl.textContent = output;
}

function startQuiz() {
  const usernameEl = document.getElementById("username");
  const ageEl = document.getElementById("age");

  if (!usernameEl || !ageEl) return;

  const nameInput = usernameEl.value.trim();
  const ageInputRaw = ageEl.value.trim();
  const ageInput = parseInt(ageInputRaw, 10);

  greetUser(nameInput);
  checkAge(ageInput);
  displaySkills();
}

const startQuizBtn = document.getElementById("start-quiz");
if (startQuizBtn) {
  startQuizBtn.addEventListener("click", startQuiz);
}

// -----------------------------
// Chatbot Form Code
// -----------------------------
const contactForm = document.getElementById("contact-form");
const sendBtn = document.getElementById("send-btn");
const messageInput = document.getElementById("message");
const retrievalDropdown = document.getElementById("retrieval-method");

const responseDiv = document.getElementById("response");
const evidenceDiv = document.getElementById("retrieved-evidence");
const confidenceDiv = document.getElementById("confidence-metrics");

const uploadBtn = document.getElementById("upload-btn");
const documentUpload = document.getElementById("document-upload");
const documentsList = document.getElementById("documents-list");

function logEvent(type, element) {
  fetch("/log-event", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      eventType: type,
      elementName: element,
      timestamp: new Date()
    })
  }).catch((error) => {
    console.error("Error logging event:", error);
  });
}

if (sendBtn) {
  sendBtn.addEventListener("click", () => {
    logEvent("click", "Send Button");
  });
}

if (messageInput) {
  messageInput.addEventListener("mouseover", () => {
    logEvent("hover", "User Input");
  });

  messageInput.addEventListener("focus", () => {
    logEvent("focus", "User Input");
  });
}

if (contactForm) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const participantID = localStorage.getItem("participantID") || "anonymous";
    const userInput = messageInput ? messageInput.value.trim() : "";
    const retrievalMethod = retrievalDropdown ? retrievalDropdown.value : "semantic";

    if (!userInput) {
      if (responseDiv) responseDiv.textContent = "Please enter a message.";
      return;
    }

    if (responseDiv) responseDiv.textContent = "Loading...";
    if (evidenceDiv) evidenceDiv.innerHTML = "";
    if (confidenceDiv) confidenceDiv.innerHTML = "";

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          participantID,
          input: userInput,
          retrievalMethod
        })
      });

      const data = await response.json();

      if (!response.ok) {
        if (responseDiv) {
          responseDiv.textContent = data.error || "Server error.";
        }
        return;
      }

      if (responseDiv) {
        responseDiv.textContent = data.botResponse || "";
      }

      if (evidenceDiv) {
        if (!data.retrievedDocuments || data.retrievedDocuments.length === 0) {
          evidenceDiv.innerHTML = "<p>No evidence retrieved.</p>";
        } else {
          evidenceDiv.innerHTML = data.retrievedDocuments
            .map(
              (doc) => `
                <div class="evidence-card">
                  <p><strong>Document:</strong> ${doc.docName}</p>
                  <p><strong>Chunk:</strong> ${doc.chunkIndex}</p>
                  <p><strong>Score:</strong> ${Number(doc.relevanceScore || 0).toFixed(4)}</p>
                  <p>${doc.chunkText}</p>
                </div>
              `
            )
            .join("");
        }
      }

      if (confidenceDiv && data.confidenceMetrics) {
        confidenceDiv.innerHTML = `
          <p><strong>Overall Confidence:</strong> ${data.confidenceMetrics.overallConfidence}</p>
          <p><strong>Retrieval Confidence:</strong> ${data.confidenceMetrics.retrievalConfidence}</p>
          <p><strong>Response Confidence:</strong> ${data.confidenceMetrics.responseConfidence ?? "N/A"}</p>
          <p><strong>Method:</strong> ${data.confidenceMetrics.retrievalMethod}</p>
        `;
      }
    } catch (error) {
      console.error("Fetch error:", error);
      if (responseDiv) {
        responseDiv.textContent = "Error connecting to server.";
      }
    }
  });
}

if (uploadBtn) {
  uploadBtn.addEventListener("click", async () => {
    const file = documentUpload && documentUpload.files ? documentUpload.files[0] : null;

    if (!file) {
      alert("Choose a file first.");
      return;
    }

    const formData = new FormData();
    formData.append("document", file);

    try {
      const response = await fetch("/upload-document", {
        method: "POST",
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        alert(data.error || "Upload failed.");
        return;
      }

      alert(`Uploaded: ${data.filename}`);
      documentUpload.value = "";
      loadDocuments();
    } catch (error) {
      console.error("Upload error:", error);
      alert("Error uploading document.");
    }
  });
}

async function loadDocuments() {
  if (!documentsList) return;

  try {
    const response = await fetch("/documents");
    const docs = await response.json();

    documentsList.innerHTML = "";

    docs.forEach((doc) => {
      const li = document.createElement("li");
      li.textContent = `${doc.filename} - ${doc.processingStatus}`;
      documentsList.appendChild(li);
    });
  } catch (error) {
    console.error("Error loading documents:", error);
  }
}

loadDocuments();