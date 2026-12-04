// The app that loads this package decides where debug lines go; until it
// sets a sink they are dropped.
let sink: (text: string) => void = () => {};

export function on_debug(write: (text: string) => void): void {
  sink = write;
}

export function debug(text: string): void {
  sink(text);
}
