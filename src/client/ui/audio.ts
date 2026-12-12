import { defaults, type Mixer, volumes } from "../audio/mixer.ts";
import { element } from "./element.ts";
import { translate } from "./language.ts";
import { type Preferences, save } from "./settings.ts";

export function audioPanel(settings: Preferences, mixer: Mixer) {
  const mute = element<HTMLInputElement>("mute");
  const reset = element<HTMLButtonElement>("resetAudio");
  function change() {
    mixer.configure(settings.audio);
    save(settings);
    render();
  }
  const controls = volumes.map((key) => {
    const label = document.createElement("label"),
      name = document.createElement("span"),
      input = document.createElement("input"),
      output = document.createElement("output");
    input.type = "range";
    input.id = `volume-${key}`;
    label.htmlFor = input.id;
    output.htmlFor.add(input.id);
    input.oninput = () => {
      settings.audio[key] = input.valueAsNumber;
      change();
    };
    label.append(name, output, input);
    element("volumes").append(label);
    return { name, input, output, key };
  });
  function render() {
    const t = translate(settings.language);
    element("audio").textContent = t.audio;
    element("muteAll").textContent = t.muteAll;
    mute.checked = settings.audio.muted;
    reset.textContent = t.resetAudio;
    for (const { input, output, name, key } of controls) {
      name.textContent = t[key];
      input.value = String(settings.audio[key]);
      output.value = `${input.value}%`;
    }
  }
  mute.onchange = () => {
    settings.audio.muted = mute.checked;
    change();
  };
  reset.onclick = () => {
    settings.audio = { ...defaults };
    change();
  };
  mixer.configure(settings.audio);
  return render;
}
