# Earthwork

Earthwork is a first-person construction simulator set in North Yard. Dig a trench with the excavator, load and haul soil with the tracked skid steer and dump truck, push a ridge with the bulldozer, or stock the pallet bay with the forklift and tower crane.

**[Play Earthwork in your browser](https://gregwhitaker.github.io/earthwork/)**

![The excavator drops soil into the orange dump truck beside a fresh cut in North Yard.](docs/screenshots/north-yard.webp)

## Your first haul

1. Start in the excavator's **Dig** mode. Click a patch of ground within reach and press **Space** to scoop. A full bucket holds 0.5 m³.
2. Click the truck bed or select **Aim at truck bed**. Once the bucket is over the bed, press **Space** to empty it. Use **Return to dig area** for the next scoop. Four full buckets meet the 2.0 m³ target.
3. Press **V** to take the wheel of the dump truck. Drive to open ground and stop. Press **Space** to tip the soil into a spoil pile, then press it again to lower the bed before driving away.

Driving leaves marks in the dirt. The dump truck stamps wide chevrons, the forklift leaves narrow ribbed tracks, and the excavator and bulldozer press in their steel treads. The skid steer's rubber tracks leave two bands of staggered tread blocks, even in a pivot turn. Digging or covering them with fresh soil clears the marks.

## Load soil with the skid steer

Choose **Skid steer** in the toolbar. It starts facing a stockpile with the bucket down. Press **Space** to scoop up to 0.4 m³, then use **↑** to raise the arms. Drive to open ground and press **Space** to dump. To load the truck, raise the arms fully, approach the side of the bed, and dump when the bucket marker is inside. Back clear and use **↓** to lower the arms for another scoop.

![The yellow skid steer with its bucket lowered. Its rubber tracks wrap around a raised rear drive sprocket and four lower rollers.](docs/screenshots/tracked-skid-steer.webp)

## Push dirt with the bulldozer

Choose **Bulldozer** in the toolbar. It starts facing a dirt pile with its blade down. Hold **W** to cut a path and push a ridge ahead of the blade. Press **Space** to raise the blade for travel, or back away with **S** to leave the ridge in place.

## Stock the pallet bay

The forklift starts with its forks under the water drums. Press **Space** to lift the pallet, drive it into the striped bay, then stop and press **Space** to set it down. For the form oil and bagged cement, approach from any side with the forks low. Use **Q / E** to match the spacing of the two openings and drive straight in.

Choose **Tower crane** to take the high cab. On a fresh site the hook starts over the bagged cement. Press **Space** to hook the pallet and **↑** to lift it clear. Swing the jib and move the trolley until the ground marker is inside the striped bay, then lower the pallet with **↓** and press **Space** to unhook it.

## Controls

Choose a cab in the toolbar or press **V** to cycle through them. In the excavator, select **Dig** or **Drive**, or press **T** to switch. The on-screen controls also work with touch.

| Key | Excavator · Dig | Excavator · Drive | Dump truck | Forklift | Tower crane | Bulldozer | Skid steer |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **W / S** | Raise / lower boom | Forward / reverse | Forward / reverse | Forward / reverse | Move trolley out / in | Forward / reverse | Forward / reverse |
| **A / D** | Swing cab | Turn tracks, even in place | Steer | Steer | Slew jib left / right | Turn tracks, even in place | Turn tracks, even in place |
| **Q / E** | Curl / open bucket | Swing cab independently | — | Narrow / spread forks | — | — | — |
| **↑ / ↓** | Extend / retract stick | — | — | Raise / lower forks | Raise / lower hook | — | Raise / lower lift arms |
| **Space** | Scoop / empty bucket | Enter Dig and use bucket | Tip / lower bed when stopped | Pick up / set down when stopped | Hook / unhook pallet | Raise / lower blade | Scoop / dump soil |

Drag to look around. **C** centers the view and, in excavator Drive mode, aligns the cab with the tracks. **H** opens the operator guide, **P** pauses, and **M** toggles sound. **F** or the toolbar's fullscreen button toggles fullscreen. **Esc** exits it.

## Save your site

Press **P** or tap **Pause**, then choose **Save site** for a manual checkpoint. It includes the terrain, tread marks, vehicles, cargo, and objective progress.

**Autosave every minute** is on by default and keeps a separate checkpoint. The first autosave runs after one minute of play. Each additional minute saves any changes. Pausing or switching tabs pauses the timer. You can turn autosave off in the pause menu, and the browser remembers your choice.

Reopen the game at the same address in the same browser profile and choose **Resume** to continue from the newest checkpoint. During play, **Load site** restores your manual save, or the autosave if it is your only checkpoint.

## Run locally

With Node.js installed, run this command from the repository root.

```sh
npm start
```

Open [localhost:5173](http://localhost:5173).

## License

Earthwork's original code is licensed under the [Apache License 2.0](LICENSE). For bundled libraries, fonts, and images, see the [third-party credits and licenses](earthwork/dist/assets/credits.txt).
