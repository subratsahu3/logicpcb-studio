# LogicPCB Studio

An interactive, 100% browser-based **Digital Electronics Simulator & PCB Designer** styled with a frosted translucent **Liquid Glass** UI.

**Live Website:** [https://subratsahu3.github.io/logicpcb-studio/](https://subratsahu3.github.io/logicpcb-studio/)

## Features

- **48 Electronic Components & Smart Devices**
  - **Inputs & Power:** Toggle Switch, Push Button, Clock Generator, VCC (+5V), GND
  - **Sensors & Devices:** LDR Light Sensor, PIR Motion Sensor (`HC-SR501`), Temp/Fire Sensor (`LM35`), IR Obstacle Sensor, Rain/Moisture Sensor, 5V Relay Module (`SRD-05VDC`), Microcontroller (`ATmega328P`)
  - **Passives & Discrete:** Resistor (live color bands), Decoupling Capacitor, Signal Diode (`1N4148`), NPN Transistor (`2N2222A`), Pull-Up Resistor
  - **Logic Gates & ICs:** NOT, BUF, AND, OR, NAND, NOR, XOR, XNOR, SR Latch, D/JK/T Flip-Flops, Half/Full Adders, 2:1 & 4:1 MUX, 1:2 Demux, 2-to-4 Decoder, 2-Bit Comparator, 4-Bit Shift Register, 4-Bit Counter
  - **Animated Outputs & Displays:** LED, RGB LED (live color mixing), 4-LED Bar Graph, Piezo Buzzer (Web Audio), Spinning DC Fan/Motor, Rotating Servo Actuator, AC Smart Bulb, Backlit 16×2 LCD Display, 7-Segment Display, Logic Probe
- **Effortless Wiring:** Drag-to-wire *or* click-to-wire with **magnetic pin snapping**, compatible pin highlighting, animated signal flow pulses, and grid snap toggle.
- **13 Built-In Circuits:** Includes real-life systems (*Traffic Light Controller*, *Smart Cooling Fan*, *Motion Porch & Auto-Door*, *Home Burglar Alarm*, *Smart Auto Night Lamp*, *Staircase 2-Way Switch*, *Car Seatbelt Alert*) plus classic digital logic demos.
- **PCB Layout & 3D Preview:** Auto-Place, Manhattan Auto-Route (Top/Bottom copper layers + vias), live glowing LEDs/bulb/LCD on the PCB, **2D / 3D isometric tilt preview**, DRC validation, and **Gerber / SVG / BOM CSV / JSON** exports.
- **Truth Table & Waveforms:** Auto-generated combinational truth table with CSV export and real-time logic analyzer waveforms.

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
