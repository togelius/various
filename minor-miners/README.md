# Minor Miners

*They yearn for the mine.*

A turn-based colliery management game set in early industrial England. You manage Little Hope Colliery: haul, screen, pump, and try to turn a profit without the operation collapsing into chaos, debt, or a strongly-worded letter.

Open `minor-miners/index.html` in a browser, or serve the folder and play on a phone or a laptop.

## The first slice

Four quarters in 1842. Two faces, one door, the mill order, the pump, and the Shaw family.

Nell Shaw, nine, starts on the west door. The planning screen says whether the current plan fills the mill order, and marks the step that is limiting the coal: digging, hauling, or sorting. Leave Nell on the door and the screens cannot fill the order. Move her to sorting and the west road backs up. Wedge the door and the queue clears, at the cost of the east road's air. Fit a door that shuts itself, and it costs money, timber, and some west output.

Planning is reversible until you ring the bell. The forecast shows the numbers and the names.

## Playing

| | |
| --- | --- |
| Nell | door, screens, or haulage |
| Door | keep shut, wedge open, or rehang as self-closing |
| Shift | nine hours or eleven |
| Buy | lamp oil and timber |
| Pump | leave, patch, or overhaul |
| Bell | Enter |
| Undo | Z, until the bell |

After each shift you remit £0, £10, £20, or £30 to the owners. The slice asks for £100 across the year. The ending is two letters: the shareholders' and the village paper's.

## Tests

```
node --test minor-miners/test/sim.test.js
```
