#!/bin/sh
# Lädt die offenen Rohdaten nach .daten/ (rund 250 MB). Vorhandene Dateien bleiben. Lizenzen: docs/DATEN.md
set -e
cd "$(dirname "$0")/../.."
mkdir -p .daten
cd .daten
hol() { [ -s "$1" ] || { curl -sSfL --retry 3 -o "$1.teil" "$2" && mv "$1.teil" "$1"; }; }
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in admin_1_states_provinces roads railroads ports airports populated_places admin_0_countries land lakes rivers_lake_centerlines geography_marine_polys; do
  hol "ne_10m_$f.geojson" "$NE/ne_10m_$f.geojson"
done
hol pop.csv https://raw.githubusercontent.com/datasets/population/main/data/population.csv
hol gdp.csv https://raw.githubusercontent.com/datasets/gdp/main/data/gdp.csv
hol weltbank-staat.csv https://raw.githubusercontent.com/light-and-salt/World-Bank-Data-by-Indicators/master/public-sector/public-sector.csv
hol pop.gpkg.gz https://geodata-eu-central-1-kontur-public.s3.amazonaws.com/kontur_datasets/kontur_population_20231101_r4.gpkg.gz
[ -s pop.gpkg ] || gunzip -kf pop.gpkg.gz
# Höhen und Meerestiefen für Schattierung und Meeresboden, 1.024 Kacheln
mkdir -p hoehe
: > hoehe/liste
for x in $(seq 0 31); do for y in $(seq 0 31); do
  [ -s "hoehe/5-$x-$y.png" ] || printf 'url=https://elevation-tiles-prod.s3.amazonaws.com/terrarium/5/%s/%s.png\noutput=hoehe/5-%s-%s.png\n' "$x" "$y" "$x" "$y" >> hoehe/liste
done; done
[ ! -s hoehe/liste ] || curl -sSf --retry 3 -Z --parallel-max 24 -K hoehe/liste
