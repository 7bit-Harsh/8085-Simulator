// 8085 Simulator UI Controller

const simulator = new Simulator8085();
let runInterval = null;
let executionSpeed = 500;

// DOM Elements
const codeEditor = document.getElementById('codeEditor');
const loadBtn = document.getElementById('loadBtn');
const runBtn = document.getElementById('runBtn');
const stepBtn = document.getElementById('stepBtn');
const resetBtn = document.getElementById('resetBtn');
const clearBtn = document.getElementById('clearBtn');
const statusText = document.getElementById('statusText');
const speedSlider = document.getElementById('speedSlider');
const speedValue = document.getElementById('speedValue');
const currentLine = document.getElementById('currentLine');
const currentAddress = document.getElementById('currentAddress');
const memoryStart = document.getElementById('memoryStart');
const refreshMemory = document.getElementById('refreshMemory');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    updateUI();
    updateMemoryView();
    setupEventListeners();
});

function setupEventListeners() {
    loadBtn.addEventListener('click', loadProgram);
    runBtn.addEventListener('click', toggleRun);
    stepBtn.addEventListener('click', stepExecution);
    resetBtn.addEventListener('click', resetSimulator);
    clearBtn.addEventListener('click', clearEditor);
    speedSlider.addEventListener('input', (e) => {
        executionSpeed = parseInt(e.target.value);
        speedValue.textContent = executionSpeed + 'ms';
        if (runInterval) {
            clearInterval(runInterval);
            startRunning();
        }
    });
    refreshMemory.addEventListener('click', updateMemoryView);
}

function loadProgram() {
    const code = codeEditor.value.trim();
    if (!code) {
        alert('Please enter some assembly code!');
        return;
    }

    try {
        simulator.loadProgram(code);
        statusText.textContent = 'Program loaded successfully';
        statusText.style.color = '#28a745';
        updateUI();
        updateMemoryView();
    } catch (error) {
        statusText.textContent = 'Error: ' + error.message;
        statusText.style.color = '#dc3545';
        alert('Error loading program: ' + error.message);
    }
}

function stepExecution() {
    if (simulator.isHalted) {
        statusText.textContent = 'Program halted';
        statusText.style.color = '#ffc107';
        return;
    }

    try {
        const success = simulator.step();
        if (!success) {
            statusText.textContent = 'Program completed';
            statusText.style.color = '#28a745';
            simulator.isHalted = true;
        } else {
            statusText.textContent = 'Stepping...';
            statusText.style.color = '#17a2b8';
        }
        updateUI();
        updateMemoryView();
    } catch (error) {
        statusText.textContent = 'Error: ' + error.message;
        statusText.style.color = '#dc3545';
        alert('Execution error: ' + error.message);
        simulator.isHalted = true;
    }
}

function toggleRun() {
    if (runInterval) {
        stopRunning();
    } else {
        if (simulator.program.length === 0) {
            alert('Please load a program first!');
            return;
        }
        if (simulator.isHalted) {
            alert('Program is halted. Please reset to run again.');
            return;
        }
        startRunning();
    }
}

function startRunning() {
    runBtn.textContent = 'Stop';
    runBtn.classList.remove('btn-success');
    runBtn.classList.add('btn-danger');
    statusText.textContent = 'Running...';
    statusText.style.color = '#17a2b8';
    
    runInterval = setInterval(() => {
        if (simulator.isHalted) {
            stopRunning();
            statusText.textContent = 'Program completed';
            statusText.style.color = '#28a745';
            return;
        }

        try {
            const success = simulator.step();
            updateUI();
            updateMemoryView();
            
            if (!success) {
                stopRunning();
                statusText.textContent = 'Program completed';
                statusText.style.color = '#28a745';
            }
        } catch (error) {
            stopRunning();
            statusText.textContent = 'Error: ' + error.message;
            statusText.style.color = '#dc3545';
            alert('Execution error: ' + error.message);
        }
    }, executionSpeed);
}

function stopRunning() {
    if (runInterval) {
        clearInterval(runInterval);
        runInterval = null;
    }
    runBtn.textContent = 'Run';
    runBtn.classList.remove('btn-danger');
    runBtn.classList.add('btn-success');
}

function resetSimulator() {
    stopRunning();
    simulator.reset();
    statusText.textContent = 'Reset';
    statusText.style.color = '#667eea';
    updateUI();
    updateMemoryView();
}

function clearEditor() {
    codeEditor.value = '';
    resetSimulator();
}

function updateUI() {
    // Update registers
    document.getElementById('regA').value = formatHex(simulator.registers.A, 2);
    document.getElementById('regB').value = formatHex(simulator.registers.B, 2);
    document.getElementById('regC').value = formatHex(simulator.registers.C, 2);
    document.getElementById('regD').value = formatHex(simulator.registers.D, 2);
    document.getElementById('regE').value = formatHex(simulator.registers.E, 2);
    document.getElementById('regH').value = formatHex(simulator.registers.H, 2);
    document.getElementById('regL').value = formatHex(simulator.registers.L, 2);

    // Update register pairs
    document.getElementById('regBC').value = formatHex(simulator.getRegisterPair('B', 'C'), 4);
    document.getElementById('regDE').value = formatHex(simulator.getRegisterPair('D', 'E'), 4);
    document.getElementById('regHL').value = formatHex(simulator.getRegisterPair('H', 'L'), 4);

    // Update special registers
    document.getElementById('regSP').value = formatHex(simulator.SP, 4);
    document.getElementById('regPC').value = formatHex(simulator.PC, 4);

    // Update flags
    updateFlag('flagS', simulator.flags.S);
    updateFlag('flagZ', simulator.flags.Z);
    updateFlag('flagAC', simulator.flags.AC);
    updateFlag('flagP', simulator.flags.P);
    updateFlag('flagCY', simulator.flags.CY);

    // Update current line and address
    if (simulator.PC < simulator.program.length) {
        currentLine.textContent = simulator.PC + 1;
        currentAddress.textContent = formatHex(simulator.PC, 4) + 'H';
    } else {
        currentLine.textContent = '-';
        currentAddress.textContent = formatHex(simulator.PC, 4) + 'H';
    }
}

function updateFlag(flagId, value) {
    const flagElement = document.getElementById(flagId);
    flagElement.textContent = value;
    if (value === 1) {
        flagElement.classList.add('active');
    } else {
        flagElement.classList.remove('active');
    }
}

function updateMemoryView() {
    const memoryView = document.getElementById('memoryView');
    const startAddr = parseInt(memoryStart.value, 16) || 0x2000;
    const rows = 16;
    const cols = 16;
    
    memoryView.innerHTML = '';

    // Header row with addresses
    for (let col = 0; col <= cols; col++) {
        const cell = document.createElement('div');
        cell.className = 'memory-cell address';
        if (col === 0) {
            cell.textContent = 'Addr';
        } else {
            cell.textContent = formatHex((col - 1), 1);
        }
        memoryView.appendChild(cell);
    }

    // Memory cells
    for (let row = 0; row < rows; row++) {
        const addr = startAddr + (row * cols);
        
        // Row address
        const addrCell = document.createElement('div');
        addrCell.className = 'memory-cell address';
        addrCell.textContent = formatHex(addr, 4);
        memoryView.appendChild(addrCell);

        // Memory values
        for (let col = 0; col < cols; col++) {
            const memAddr = addr + col;
            const cell = document.createElement('div');
            cell.className = 'memory-cell';
            
            if (memAddr < simulator.memory.length) {
                cell.textContent = formatHex(simulator.memory[memAddr], 2);
                
                // Highlight if this is the PC location
                if (memAddr === simulator.PC && simulator.program.length > 0) {
                    cell.classList.add('pc');
                }
            } else {
                cell.textContent = '--';
            }
            
            memoryView.appendChild(cell);
        }
    }
}

function formatHex(value, digits) {
    return value.toString(16).toUpperCase().padStart(digits, '0');
}

// Highlight current instruction in editor (optional enhancement)
codeEditor.addEventListener('input', () => {
    // Could add syntax highlighting here
});

// Example program in editor
const exampleProgram = `MVI A, 05H
MVI B, 03H
ADD B
STA 2000H
HLT`;

codeEditor.value = exampleProgram;

