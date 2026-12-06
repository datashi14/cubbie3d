// Cubbie3D ObjectScan calibration coupon v1. Dimensions in mm.
// Print flat on base, without scaling. All surfaces are original geometry.
$fn=96;
difference() {
    union() {
        cube([120,80,8]);
        translate([8,43,8]) cube([30,27,12]);
        translate([8,55,20]) cube([30,15,10]);
        translate([58,55,8]) cylinder(d=20,h=16);
        translate([92,55,8]) cylinder(d=30,h=16);
        translate([92,15,8]) cube([20,18,8]);
    }
    // Through holes, separate from raised bosses.
    translate([20,19,-1]) cylinder(d=12,h=10);
    translate([56,19,-1]) cylinder(d=16,h=10);
    // Rectangular slot through base.
    translate([77,8,-1]) cube([8,24,10]);
}
