// 8085 Microprocessor Simulator Core

class Simulator8085 {
    constructor() {
        // 8-bit registers
        this.registers = {
            A: 0x00,  // Accumulator
            B: 0x00,
            C: 0x00,
            D: 0x00,
            E: 0x00,
            H: 0x00,
            L: 0x00
        };

        // 16-bit registers
        this.SP = 0x0000;  // Stack Pointer
        this.PC = 0x0000;  // Program Counter

        // Flags: S, Z, AC, P, CY
        this.flags = {
            S: 0,  // Sign flag
            Z: 0,  // Zero flag
            AC: 0, // Auxiliary carry flag
            P: 0,  // Parity flag
            CY: 0  // Carry flag
        };

        // Memory (64KB)
        this.memory = new Array(65536).fill(0);

        // Program storage
        this.program = [];
        this.isRunning = false;
        this.isHalted = false;
    }

    // Get register pair value (16-bit)
    getRegisterPair(reg1, reg2) {
        return (this.registers[reg1] << 8) | this.registers[reg2];
    }

    // Set register pair value (16-bit)
    setRegisterPair(reg1, reg2, value) {
        this.registers[reg1] = (value >> 8) & 0xFF;
        this.registers[reg2] = value & 0xFF;
    }

    // Update flags based on result
    updateFlags(result, is8bit = true) {
        const mask = is8bit ? 0xFF : 0xFFFF;
        const value = result & mask;

        // Sign flag (MSB)
        this.flags.S = (value >> (is8bit ? 7 : 15)) & 1;

        // Zero flag
        this.flags.Z = (value === 0) ? 1 : 0;

        // Parity flag (even parity)
        let ones = 0;
        let temp = value;
        for (let i = 0; i < (is8bit ? 8 : 16); i++) {
            if (temp & 1) ones++;
            temp >>= 1;
        }
        this.flags.P = (ones % 2 === 0) ? 1 : 0;

        // Carry flag (for 8-bit, check bit 8; for 16-bit, check bit 16)
        if (is8bit) {
            this.flags.CY = (result > 0xFF || result < 0) ? 1 : 0;
        } else {
            this.flags.CY = (result > 0xFFFF || result < 0) ? 1 : 0;
        }
    }

    // Update auxiliary carry flag (for 8-bit operations)
    updateACFlag(a, b, operation = 'add') {
        const lowerA = a & 0x0F;
        const lowerB = b & 0x0F;
        let result;

        if (operation === 'add') {
            result = lowerA + lowerB;
        } else if (operation === 'sub') {
            result = lowerA - lowerB;
        }

        this.flags.AC = (result > 0x0F || result < 0) ? 1 : 0;
    }

    // Parse immediate value (handles decimal, hex, binary)
    parseValue(value) {
        if (!value) {
            throw new Error('Value is required');
        }
        value = value.trim().toUpperCase();
        
        let result;
        if (value.endsWith('H')) {
            result = parseInt(value.slice(0, -1), 16);
        } else if (value.endsWith('B')) {
            result = parseInt(value.slice(0, -1), 2);
        } else if (value.endsWith('D')) {
            result = parseInt(value.slice(0, -1), 10);
        } else if (/^[0-9A-F]+$/.test(value)) {
            // Try hex first if all hex digits, then decimal
            result = parseInt(value, 16);
            if (isNaN(result)) {
                result = parseInt(value, 10);
            }
        } else {
            result = parseInt(value, 10);
        }
        
        if (isNaN(result)) {
            throw new Error(`Invalid value format: ${value}`);
        }
        return result;
    }

    // Parse address
    parseAddress(address) {
        if (!address) {
            throw new Error('Address is required');
        }
        address = address.trim().toUpperCase();
        let addr;
        if (address.endsWith('H')) {
            addr = parseInt(address.slice(0, -1), 16);
        } else {
            // Try hex first, then decimal
            addr = parseInt(address, 16);
            if (isNaN(addr)) {
                addr = parseInt(address, 10);
            }
        }
        if (isNaN(addr) || addr < 0 || addr > 65535) {
            throw new Error(`Invalid address: ${address}`);
        }
        return addr;
    }

    // Instruction: MVI (Move Immediate)
    MVI(reg, value) {
        const regUpper = (reg || '').toUpperCase();
        if (this.registers[regUpper] === undefined) {
            throw new Error(`Invalid register: ${reg}`);
        }
        const val = this.parseValue(value);
        if (isNaN(val) || val < 0 || val > 255) throw new Error(`Invalid value: ${value}`);
        this.registers[regUpper] = val & 0xFF;
        return 2; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: MOV (Move)
    MOV(dest, src) {
        const destUpper = (dest || '').toUpperCase();
        const srcUpper = (src || '').toUpperCase();
        
        if (srcUpper === 'M') {
            // Move from memory (HL)
            const addr = this.getRegisterPair('H', 'L');
            if (this.registers[destUpper] !== undefined) {
                this.registers[destUpper] = this.memory[addr];
            } else {
                throw new Error(`Invalid destination register: ${dest}`);
            }
        } else if (destUpper === 'M') {
            // Move to memory (HL)
            const addr = this.getRegisterPair('H', 'L');
            if (this.registers[srcUpper] !== undefined) {
                this.memory[addr] = this.registers[srcUpper];
            } else {
                throw new Error(`Invalid source register: ${src}`);
            }
        } else {
            if (this.registers[destUpper] === undefined) {
                throw new Error(`Invalid destination register: ${dest}`);
            }
            if (this.registers[srcUpper] === undefined) {
                throw new Error(`Invalid source register: ${src}`);
            }
            this.registers[destUpper] = this.registers[srcUpper];
        }
        return 1; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: ADD
    ADD(reg) {
        let value;
        const regUpper = (reg || '').toUpperCase();
        if (regUpper === 'M') {
            const addr = this.getRegisterPair('H', 'L');
            value = this.memory[addr];
        } else if (regUpper && this.registers[regUpper] !== undefined) {
            value = this.registers[regUpper];
        } else {
            // If no register specified or invalid, default to adding A to itself
            value = this.registers.A;
        }

        const result = this.registers.A + value;
        this.updateACFlag(this.registers.A, value, 'add');
        this.updateFlags(result);
        this.registers.A = result & 0xFF;
        return 1; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: SUB
    SUB(reg) {
        let value;
        const regUpper = (reg || '').toUpperCase();
        if (regUpper === 'M') {
            const addr = this.getRegisterPair('H', 'L');
            value = this.memory[addr];
        } else if (regUpper && this.registers[regUpper] !== undefined) {
            value = this.registers[regUpper];
        } else {
            // If no register specified or invalid, default to subtracting A from itself
            value = this.registers.A;
        }

        const result = this.registers.A - value;
        this.updateACFlag(this.registers.A, value, 'sub');
        this.updateFlags(result);
        this.registers.A = result & 0xFF;
        return 1; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: INR (Increment)
    INR(reg) {
        const regUpper = (reg || '').toUpperCase();
        if (regUpper === 'M') {
            const addr = this.getRegisterPair('H', 'L');
            this.memory[addr] = (this.memory[addr] + 1) & 0xFF;
            this.updateFlags(this.memory[addr]);
        } else if (this.registers[regUpper] !== undefined) {
            this.registers[regUpper] = (this.registers[regUpper] + 1) & 0xFF;
            this.updateFlags(this.registers[regUpper]);
        } else {
            throw new Error(`Invalid register: ${reg}`);
        }
        return 1; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: DCR (Decrement)
    DCR(reg) {
        const regUpper = (reg || '').toUpperCase();
        if (regUpper === 'M') {
            const addr = this.getRegisterPair('H', 'L');
            this.memory[addr] = (this.memory[addr] - 1) & 0xFF;
            this.updateFlags(this.memory[addr]);
        } else if (this.registers[regUpper] !== undefined) {
            this.registers[regUpper] = (this.registers[regUpper] - 1) & 0xFF;
            this.updateFlags(this.registers[regUpper]);
        } else {
            throw new Error(`Invalid register: ${reg}`);
        }
        return 1; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: LXI (Load Immediate Extended)
    LXI(pair, value) {
        const pairUpper = (pair || '').toUpperCase();
        const val = this.parseValue(value);
        if (isNaN(val) || val < 0 || val > 65535) throw new Error(`Invalid value: ${value}`);
        
        if (pairUpper === 'B') {
            this.setRegisterPair('B', 'C', val);
        } else if (pairUpper === 'D') {
            this.setRegisterPair('D', 'E', val);
        } else if (pairUpper === 'H') {
            this.setRegisterPair('H', 'L', val);
        } else if (pairUpper === 'SP') {
            this.SP = val & 0xFFFF;
        } else {
            throw new Error(`Invalid register pair: ${pair}`);
        }
        return 3; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: STA (Store Accumulator)
    STA(address) {
        const addr = this.parseAddress(address);
        this.memory[addr] = this.registers.A;
        return 3; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: LDA (Load Accumulator)
    LDA(address) {
        const addr = this.parseAddress(address);
        this.registers.A = this.memory[addr];
        return 3; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: JMP (Jump)
    JMP(address) {
        const addr = this.parseAddress(address);
        // For line-based execution, we need to find the line number
        // Since we don't have labels, we'll interpret address as line number (0-indexed)
        // Or we can use it as a memory address and find corresponding line
        // For simplicity, treat address as line index
        this.PC = addr;
        return 3; // Return byte size for reference
    }

    // Instruction: JC (Jump if Carry)
    JC(address) {
        if (this.flags.CY === 1) {
            const addr = this.parseAddress(address);
            this.PC = addr; // Jump to line
            return 3;
        }
        // Don't increment PC here - step() will do it
        return 3;
    }

    // Instruction: JNC (Jump if No Carry)
    JNC(address) {
        if (this.flags.CY === 0) {
            const addr = this.parseAddress(address);
            this.PC = addr; // Jump to line
            return 3;
        }
        // Don't increment PC here - step() will do it
        return 3;
    }

    // Instruction: JZ (Jump if Zero)
    JZ(address) {
        if (this.flags.Z === 1) {
            const addr = this.parseAddress(address);
            this.PC = addr; // Jump to line
            return 3;
        }
        // Don't increment PC here - step() will do it
        return 3;
    }

    // Instruction: JNZ (Jump if Not Zero)
    JNZ(address) {
        if (this.flags.Z === 0) {
            const addr = this.parseAddress(address);
            this.PC = addr; // Jump to line
            return 3;
        }
        // Don't increment PC here - step() will do it
        return 3;
    }

    // Instruction: PUSH
    PUSH(pair) {
        const pairUpper = (pair || '').toUpperCase();
        let value;
        if (pairUpper === 'B') {
            value = this.getRegisterPair('B', 'C');
        } else if (pairUpper === 'D') {
            value = this.getRegisterPair('D', 'E');
        } else if (pairUpper === 'H') {
            value = this.getRegisterPair('H', 'L');
        } else if (pairUpper === 'PSW') {
            // Push A and flags
            const flagsByte = (this.flags.S << 7) | (this.flags.Z << 6) | 
                            (this.flags.AC << 4) | (this.flags.P << 2) | 
                            (this.flags.CY << 0);
            this.SP = (this.SP - 1) & 0xFFFF;
            this.memory[this.SP] = flagsByte;
            this.SP = (this.SP - 1) & 0xFFFF;
            this.memory[this.SP] = this.registers.A;
            return 1;
        } else {
            throw new Error(`Invalid register pair for PUSH: ${pair}`);
        }

        this.SP = (this.SP - 1) & 0xFFFF;
        this.memory[this.SP] = value & 0xFF;
        this.SP = (this.SP - 1) & 0xFFFF;
        this.memory[this.SP] = (value >> 8) & 0xFF;
        return 1; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: POP
    POP(pair) {
        const pairUpper = (pair || '').toUpperCase();
        let high, low;
        low = this.memory[this.SP];
        this.SP = (this.SP + 1) & 0xFFFF;
        high = this.memory[this.SP];
        this.SP = (this.SP + 1) & 0xFFFF;
        const value = (high << 8) | low;

        if (pairUpper === 'B') {
            this.setRegisterPair('B', 'C', value);
        } else if (pairUpper === 'D') {
            this.setRegisterPair('D', 'E', value);
        } else if (pairUpper === 'H') {
            this.setRegisterPair('H', 'L', value);
        } else if (pairUpper === 'PSW') {
            // Pop A and flags
            this.registers.A = low;
            this.flags.S = (high >> 7) & 1;
            this.flags.Z = (high >> 6) & 1;
            this.flags.AC = (high >> 4) & 1;
            this.flags.P = (high >> 2) & 1;
            this.flags.CY = (high >> 0) & 1;
        } else {
            throw new Error(`Invalid register pair for POP: ${pair}`);
        }
        return 1; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: HLT (Halt)
    HLT() {
        this.isHalted = true;
        return 1; // Return byte size for reference, but don't increment PC here
    }

    // Instruction: NOP (No Operation)
    NOP() {
        return 1; // Return byte size for reference, but don't increment PC here
    }

    // Reset simulator
    reset() {
        this.registers = {
            A: 0x00, B: 0x00, C: 0x00, D: 0x00,
            E: 0x00, H: 0x00, L: 0x00
        };
        this.SP = 0x0000;
        this.PC = 0x0000;
        this.flags = { S: 0, Z: 0, AC: 0, P: 0, CY: 0 };
        this.memory = new Array(65536).fill(0);
        this.program = [];
        this.isRunning = false;
        this.isHalted = false;
    }

    // Execute a single instruction
    executeInstruction(instruction) {
        if (this.isHalted) return 0;

        // Remove comments and trim
        const cleanInstruction = instruction.split(';')[0].trim();
        if (!cleanInstruction) return 0;

        const parts = cleanInstruction.split(/\s+/);
        const opcode = parts[0].toUpperCase();
        
        // Handle operands - join remaining parts and split by comma
        const remaining = parts.slice(1).join(' ');
        const operands = remaining ? remaining.split(',').map(s => s.trim()) : [];

        try {
            switch (opcode) {
                case 'MVI':
                    if (operands.length < 2) throw new Error('MVI requires 2 operands');
                    return this.MVI(operands[0], operands[1]);
                case 'MOV':
                    if (operands.length < 2) throw new Error('MOV requires 2 operands');
                    return this.MOV(operands[0], operands[1]);
                case 'ADD':
                    return this.ADD(operands[0]);
                case 'SUB':
                    return this.SUB(operands[0]);
                case 'INR':
                    if (operands.length < 1) throw new Error('INR requires 1 operand');
                    return this.INR(operands[0]);
                case 'DCR':
                    if (operands.length < 1) throw new Error('DCR requires 1 operand');
                    return this.DCR(operands[0]);
                case 'LXI':
                    if (operands.length < 2) throw new Error('LXI requires 2 operands');
                    return this.LXI(operands[0], operands[1]);
                case 'STA':
                    if (operands.length < 1) throw new Error('STA requires 1 operand');
                    return this.STA(operands[0]);
                case 'LDA':
                    if (operands.length < 1) throw new Error('LDA requires 1 operand');
                    return this.LDA(operands[0]);
                case 'JMP':
                    if (operands.length < 1) throw new Error('JMP requires 1 operand');
                    return this.JMP(operands[0]);
                case 'JC':
                    if (operands.length < 1) throw new Error('JC requires 1 operand');
                    return this.JC(operands[0]);
                case 'JNC':
                    if (operands.length < 1) throw new Error('JNC requires 1 operand');
                    return this.JNC(operands[0]);
                case 'JZ':
                    if (operands.length < 1) throw new Error('JZ requires 1 operand');
                    return this.JZ(operands[0]);
                case 'JNZ':
                    if (operands.length < 1) throw new Error('JNZ requires 1 operand');
                    return this.JNZ(operands[0]);
                case 'PUSH':
                    if (operands.length < 1) throw new Error('PUSH requires 1 operand');
                    return this.PUSH(operands[0]);
                case 'POP':
                    if (operands.length < 1) throw new Error('POP requires 1 operand');
                    return this.POP(operands[0]);
                case 'HLT':
                    return this.HLT();
                case 'NOP':
                    return this.NOP();
                default:
                    throw new Error(`Unknown instruction: ${opcode}`);
            }
        } catch (error) {
            throw new Error(`Error executing ${instruction}: ${error.message}`);
        }
    }

    // Load program from assembly code
    loadProgram(assemblyCode) {
        this.reset();
        const lines = assemblyCode.split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0 && !line.startsWith(';'));
        
        this.program = lines;
        this.PC = 0;
    }

    // Execute next instruction from program
    step() {
        if (this.isHalted || this.PC >= this.program.length) {
            this.isHalted = true;
            return false;
        }

        const instruction = this.program[this.PC];
        if (!instruction) {
            this.isHalted = true;
            return false;
        }

        // Execute instruction (it may modify PC for jumps)
        const oldPC = this.PC;
        this.executeInstruction(instruction);
        
        // If PC wasn't changed by a jump instruction, increment it by 1 (next line)
        if (this.PC === oldPC) {
            this.PC += 1;
        }
        
        return true;
    }
}

