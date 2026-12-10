// Evita que se abra una consola adicional en Windows en las builds de release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    readit_lib::run()
}
