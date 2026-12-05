# Earthwork

Earthwork is a first-person construction simulator set in North Yard. Dig a trench, load the dirt into a truck, and haul it across the site to build a mound. You can also push soil into ridges or use the forklift and tower crane to deliver supplies to the striped pallet bay.

**[Play Earthwork in your browser](https://gregwhitaker.github.io/earthwork/)**

![A yellow excavator drops soil into an orange dump truck beside a fresh hole in North Yard.](docs/screenshots/north-yard.webp)

## How to play

A new game starts in the excavator. Your first job is to load and deliver **2.0 m³ of soil**.

1. **Dig a bucketful.** In **Dig** mode, click or tap bare ground within reach. Once the bucket is in position, select **Scoop soil**.
2. **Load the truck.** Select **Aim at truck bed**. When the bucket is over the bed, select **Load truck**. Use **Return to dig area** for the next scoop. Four full buckets meet the target.
3. **Deliver the load.** Choose **Dump truck** in the toolbar and drive to open ground. Stop, select **Tip bed**, and watch the soil form a pile behind you. When the bed is empty, select **Lower bed** to drive again.

## Controls

Choose a machine in the toolbar or press **V** to cycle through the cabs. The controls at the bottom of the screen change with your machine and work with a mouse or touchscreen.

| Action | Control |
| --- | --- |
| Drive a vehicle | **W / S** to move forward or reverse, **A / D** to steer |
| Switch the excavator between **Dig** and **Drive** | **T** |
| Use the action shown on screen | **Space** |
| Look around the cab | Drag the view. Press **C** to center it. |
| Open the operator guide for all machine controls | **H** |

## Save your site

The game autosaves changes every minute of play by default. To save before you leave, press **P** and choose **Save site**. Return to the same address in the same browser and select **Resume** to continue from your latest save.

## Run locally

With Node.js installed, run `npm start` from the repository root, then open [the local game](http://localhost:5173/).

## License

Earthwork's original code uses the [Apache License 2.0](LICENSE). Bundled assets and libraries have their own [credits and licenses](earthwork/dist/assets/credits.txt).
