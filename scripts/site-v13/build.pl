#!/usr/bin/env perl
# RevSerwis 13 — generator strony (6 usług, 30 miast × 6 usług, mapa obszaru, opinie, sitemap).
# Uruchom z katalogu projektu:  perl scripts/site-v13/build.pl   (albo: npm run site)
# Wymaga tylko Perla (jest na macOS i Linuksie). Dane: scripts/site-v13/{cities.json,reviews.json,poland-paths.svgfrag}.
use strict;
use warnings;
use utf8;
use JSON::PP;
use File::Basename qw(dirname);
use Cwd qw(abs_path);
binmode STDOUT, ':utf8';

my $DIR  = dirname(abs_path($0));
my $ROOT = abs_path("$DIR/../..");
my $PUB  = "$ROOT/Public";
my $BASE = 'https://www.revserwis.pl';
my $TEL  = '735 396 534';
my $TELH = '+48735396534';
my $MAIL = 'kontakt@revserwis.pl';
my $WA   = 'https://wa.me/48735396534?text=' . 'Dzie%C5%84%20dobry%2C%20chc%C4%99%20zapyta%C4%87%20o%20wycen%C4%99.';
my $VER  = '17.2.1';

sub slurp { my ($f) = @_; open my $h, '<:raw', $f or die "Brak pliku $f\n"; local $/; my $d = <$h>; close $h; return $d; }
my $J = JSON::PP->new->utf8;
my $CD = $J->decode(slurp("$DIR/cities.json"));
my @ORDER = @{ $CD->{order} };
my %C = %{ $CD->{cities} };
my $R = $J->decode(slurp("$DIR/reviews.json"));
my $MAP_PATHS = do { my $s = slurp("$DIR/poland-paths.svgfrag"); utf8::decode($s); $s };

my %written;
sub out {
    my ($name, $html) = @_;
    open my $h, '>:utf8', "$PUB/$name" or die "Nie mogę zapisać $name: $!\n";
    print $h $html; close $h; $written{$name} = 1;
}
sub esc { my $s = shift // ''; $s =~ s/&/&amp;/g; $s =~ s/</&lt;/g; $s =~ s/>/&gt;/g; $s =~ s/"/&quot;/g; return $s; }
sub urlenc { my $s = shift // ''; utf8::encode($s); $s =~ s/([^A-Za-z0-9\-_.~])/sprintf('%%%02X', ord $1)/ge; return $s; }
sub jsonld { my $d = shift; my $s = JSON::PP->new->canonical->encode($d); $s =~ s#</#<\\/#g; return qq{<script type="application/ld+json">$s</script>}; }
sub plural { my ($n, $a, $b, $c) = @_; return $a if $n == 1; my ($u, $t) = ($n % 10, $n % 100); return ($u >= 2 && $u <= 4 && ($t < 12 || $t > 14)) ? $b : $c; }
sub fmt_dist { my $c = shift; return 'tu jest nasza baza' unless $c->{km}; my $m = $c->{min}; my $t = $m < 60 ? "$m min" : int($m / 60) . ' h' . ($m % 60 ? ' ' . ($m % 60) . ' min' : ''); return "ok. $c->{km} km · ok. $t dojazdu"; }
sub home_region { my $c = shift; return $c->{region} eq 'pomorskie' || $c->{region} eq 'zachodniopomorskie'; }

# ------------------------------------------------------------------
# Usługi
# Dane usług: scripts/site-v13/services.json (te same czyta serwer w lib/seo).
my @SERVICES = @{ $J->decode(slurp("$DIR/services.json"))->{services} };
my @THINGS = @{ $J->decode(slurp("$DIR/things.json"))->{things} };
my @PLACES = @{ $J->decode(slurp("$DIR/places.json"))->{places} };
my %SVC = map { $_->{key} => $_ } @SERVICES;
# Podstrony B2B (17.0): treści w b2b-uslugi.json i b2b-branze.json; same podstrony generuje serwer (lib/seo/b2b.js).
my $B2BD = $J->decode(slurp("$DIR/b2b-uslugi.json"));
my @B2B = @{ $B2BD->{services} };
my @B2B_CITIES = @{ $B2BD->{cities} };
my @BRANZE = @{ $J->decode(slurp("$DIR/b2b-branze.json"))->{industries} };
my $B2B_FOOT = join ' · ', map { qq{<a href="/$_->{slug}.html">$_->{name}</a>} } @B2B;

# ------------------------------------------------------------------
# Wspólne elementy
# ------------------------------------------------------------------
my @NAV = (['index.html#uslugi', 'Usługi', 'uslugi'], ['obszar-dzialania.html', 'Obszar działania', 'obszar'], ['dla-firm.html', 'Dla firm', 'firmy'], ['realizacje.html', 'Opinie i realizacje', 'opinie'], ['po-drodze.html', 'Po drodze', 'podrodze'], ['kontakt.html', 'Kontakt', 'kontakt']);

my $ORG = {
  '@context' => 'https://schema.org', '@type' => 'MovingCompany', '@id' => "$BASE/#organization",
  name => 'RevSerwis', alternateName => 'Rev Serwis', legalName => 'Rev Serwis Kacper Taczała', taxID => '8393269274',
  url => "$BASE/", telephone => $TELH, email => $MAIL, logo => "$BASE/favicon-512x512.png", image => ["$BASE/assets/brand/og-revserwis.png"],
  priceRange => '$$',
  # Firma bez stałego biura (dojazd do klienta) — bez adresu, z listą obsługiwanych miejscowości.
  areaServed => [
    (map { { '@type' => 'City', name => $C{$_}{name} } } grep { $C{$_}{tier} eq 'baza' || $C{$_}{tier} eq 'blisko' } @ORDER),
    (map { { '@type' => 'Place', name => $_->{name} } } @PLACES),
    { '@type' => 'AdministrativeArea', name => 'województwo pomorskie' }, { '@type' => 'AdministrativeArea', name => 'województwo zachodniopomorskie' }, { '@type' => 'Country', name => 'Polska' } ],
  knowsLanguage => ['pl', 'en'],
  contactPoint => [ { '@type' => 'ContactPoint', telephone => $TELH, email => $MAIL, contactType => 'customer service', areaServed => 'PL', availableLanguage => ['Polish'] } ],
  hasOfferCatalog => { '@type' => 'OfferCatalog', name => 'Usługi RevSerwis', itemListElement => [ map { { '@type' => 'Offer', itemOffered => { '@type' => 'Service', name => $_->{name}, url => "$BASE/$_->{page}" } } } @SERVICES ] },
  aggregateRating => { '@type' => 'AggregateRating', ratingValue => '5.0', reviewCount => $R->{google}{count} + $R->{fixly}{count}, bestRating => '5' },
  openingHoursSpecification => [ { '@type' => 'OpeningHoursSpecification', dayOfWeek => [qw(Monday Tuesday Wednesday Thursday Friday Saturday Sunday)], opens => '00:00', closes => '23:59' } ],
  hasMap => $R->{google}{url},
  sameAs => ['https://www.facebook.com/profile.php?id=61591448955070', 'https://www.instagram.com/revserwis_/', $R->{google}{url}, $R->{fixly}{url}],
};

sub head {
  my (%o) = @_;
  my $title = esc($o{title}); my $desc = esc($o{desc}); my $canon = "$BASE/" . ($o{path} eq 'index.html' ? '' : $o{path});
  my $robots = $o{noindex} ? '<meta name="robots" content="noindex, follow">' : '';
  my $ld = join "\n", map { jsonld($_) } @{ $o{ld} || [] };
  return <<"HTML";
<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>$title</title>
<meta name="description" content="$desc">
<link rel="canonical" href="$canon">
$robots
<meta name="theme-color" content="#030303">
<meta property="og:type" content="website">
<meta property="og:locale" content="pl_PL">
<meta property="og:site_name" content="RevSerwis">
<meta property="og:title" content="$title">
<meta property="og:description" content="$desc">
<meta property="og:url" content="$canon">
<meta property="og:image" content="$BASE/assets/brand/og-revserwis.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="geo.region" content="PL-22">
<meta name="geo.placename" content="Słupsk">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
@{[ $o{css} // qq{<link rel="stylesheet" href="/assets/rev13.css?v=$VER">} ]}
<script src="/assets/pomiar.js?v=$VER" defer></script>
@{[ $o{headx} // q{} ]}
$ld
</head>
<body>
<a class="skip" href="#tresc">Przejdź do treści</a>
HTML
}

sub header {
  my ($active) = @_; $active //= '';
  my $nav = join '', map { my $cur = $_->[2] eq $active ? ' aria-current="page"' : ''; qq{<a href="/$_->[0]"$cur>$_->[1]</a>} } @NAV;
  my $mnav = join '', map { qq{<a href="/$_->{page}"><i class="fa-solid $_->{icon}"></i>$_->{name}</a>} } @SERVICES;
  $mnav .= join '', map { qq{<a href="/$_->[0]"><i class="fa-solid fa-angle-right"></i>$_->[1]</a>} } grep { $_->[2] ne 'uslugi' } @NAV;
  return <<"HTML";
<header class="hdr"><div class="wrap">
  <a class="brand" href="/" aria-label="RevSerwis — strona główna"><img src="/assets/brand/revserwis-mark.png" alt="" width="34" height="34"><span>Rev<b>Serwis</b></span></a>
  <nav class="nav" aria-label="Główne menu">$nav</nav>
  <div class="right">
    <a class="tel" href="tel:$TELH" aria-label="Zadzwoń $TEL"><i class="fa-solid fa-phone"></i><span>$TEL</span></a>
    <a class="btn btn-mint btn-sm hide-sm" href="/wycena.html">Wyceń zlecenie</a>
    <button class="icon-btn menu-btn" type="button" aria-expanded="false" aria-controls="mnav" aria-label="Menu"><i class="fa-solid fa-bars"></i></button>
  </div>
</div></header>
<nav class="mnav" id="mnav" aria-label="Menu">$mnav<a class="btn btn-mint" href="/wycena.html">Wyceń zlecenie</a></nav>
HTML
}

sub footer {
  my (%o) = @_;
  my $svc = join '', map { qq{<li><a href="/$_->{page}">$_->{name}</a></li>} } @SERVICES;
  my $cities = join ' · ', map { qq{<a href="/uslugi-$_.html">$C{$_}{name}</a>} } @ORDER;
  my $year = (localtime)[5] + 1900;
  return <<"HTML";
<footer class="foot"><div class="wrap">
  <div class="cols">
    <div><a class="brand" href="/"><img src="/assets/brand/revserwis-mark.png" alt="" width="30" height="30"><span>Rev<b>Serwis</b></span></a>
      <p style="margin-top:14px">Przeprowadzki, opróżnianie, transport, odbiór odpadów, rozbiórki i przewóz osób. Baza w Słupsku, cała Polska z partnerami.</p>
      <div class="soc"><a href="https://www.facebook.com/profile.php?id=61591448955070" aria-label="Facebook" rel="noopener" target="_blank"><i class="fa-brands fa-facebook-f"></i></a><a href="https://www.instagram.com/revserwis_/" aria-label="Instagram" rel="noopener" target="_blank"><i class="fa-brands fa-instagram"></i></a><a href="$R->{google}{url}" aria-label="Wizytówka Google" rel="noopener" target="_blank"><i class="fa-brands fa-google"></i></a></div></div>
    <div><h4>Usługi</h4><ul>$svc</ul></div>
    <div><h4>RevSerwis</h4><ul><li><a href="/obszar-dzialania.html">Obszar działania</a></li><li><a href="/dla-firm.html">Dla firm</a></li><li><a href="/realizacje.html">Opinie i realizacje</a></li><li><a href="/po-drodze.html">Po drodze</a></li><li><a href="/polityka-prywatnosci.html">Polityka prywatności</a></li></ul></div>
    <div><h4>Kontakt</h4><ul><li><a href="tel:$TELH">$TEL</a></li><li><a href="mailto:$MAIL">$MAIL</a></li><li><a href="$WA" rel="noopener" target="_blank">WhatsApp</a></li><li><a href="/obszar-dzialania.html">Słupsk i okolice: dojeżdżamy do Ciebie</a></li><li>7 dni w tygodniu, 24 h</li></ul></div>
  </div>
  <div class="cityfoot">Dla firm: $B2B_FOOT</div>
  <div class="cityfoot" style="margin-top:10px">Działamy w: $cities</div>
  <div class="legal"><span>© $year Rev Serwis Kacper Taczała · NIP 8393269274 · REGON 545866163</span><span><a href="/polityka-prywatnosci.html">Polityka prywatności</a> · <button type="button" data-cookie-settings style="all:unset;cursor:pointer;text-decoration:underline">Ustawienia cookies</button></span></div>
</div></footer>
<div class="mbar"><a href="tel:$TELH"><i class="fa-solid fa-phone"></i>Zadzwoń</a><a class="wa" href="$WA" rel="noopener" target="_blank"><i class="fa-brands fa-whatsapp"></i>WhatsApp</a><a class="q" href="/wycena.html">Wyceń</a></div>
<script src="/assets/rev13.js?v=$VER" defer></script>
@{[ $o{scripts} // '' ]}
</body>
</html>
HTML
}

sub page {
  my (%o) = @_;
  return head(%o) . header($o{active}) . qq{<main id="tresc">} . $o{body} . qq{</main>\n} . footer(scripts => $o{scripts});
}

sub crumbs {
  my @c = @_;
  my $html = join ' <span aria-hidden="true">›</span> ', map { $_->[1] ? qq{<a href="/$_->[1]">} . esc($_->[0]) . '</a>' : '<span>' . esc($_->[0]) . '</span>' } (['RevSerwis', 'index.html'], @c);
  $html =~ s#href="/index.html"#href="/"#;
  my $i = 0;
  my $ld = { '@context' => 'https://schema.org', '@type' => 'BreadcrumbList', itemListElement => [ map { $i++; { '@type' => 'ListItem', position => $i, name => $_->[0], ($_->[1] ? (item => "$BASE/" . ($_->[1] eq 'index.html' ? '' : $_->[1])) : ()) } } (['RevSerwis', 'index.html'], @c) ] };
  return (qq{<nav class="crumbs wrap" aria-label="Okruszki">$html</nav>}, $ld);
}

sub faq_html {
  my ($list) = @_;
  my $h = join '', map { '<details><summary>' . esc($_->[0]) . '</summary><p>' . esc($_->[1]) . '</p></details>' } @$list;
  my $ld = { '@context' => 'https://schema.org', '@type' => 'FAQPage', mainEntity => [ map { { '@type' => 'Question', name => $_->[0], acceptedAnswer => { '@type' => 'Answer', text => $_->[1] } } } @$list ] };
  return (qq{<div class="faq">$h</div>}, $ld);
}

sub final_cta {
  my ($t, $link) = @_; $t //= 'Opisz zlecenie, wycenę dostaniesz do 24 h.'; $link //= '/wycena.html';
  return qq{<section class="final"><div class="wrap"><div class="box"><div><h2>$t</h2><p>Bezpłatnie i bez zobowiązań. W pilnych sprawach zadzwoń: $TEL.</p></div><a class="btn btn-dark" href="$link">Wyceń zlecenie</a></div></div></section>};
}

sub rating_boxes {
  return qq{<div class="rate"><a href="$R->{google}{url}" rel="noopener" target="_blank"><div class="src"><i class="fa-brands fa-google"></i>Google</div><b>$R->{google}{rating}</b><span class="stars" aria-hidden="true">★★★★★</span><small>$R->{google}{count} opinii</small></a><a href="$R->{fixly}{url}" rel="noopener" target="_blank"><div class="src"><span class="fixly">F</span>Fixly</div><b>$R->{fixly}{rating}</b><span class="stars" aria-hidden="true">★★★★★</span><small>$R->{fixly}{count} opinii</small></a></div>};
}

my $VAN = q{<svg viewBox="0 0 320 200" fill="none" aria-hidden="true"><rect x="20" y="40" width="190" height="110" rx="14" stroke="#03f0ba" stroke-width="6"/><path d="M210 70h48l36 40v40h-84z" stroke="#03f0ba" stroke-width="6" stroke-linejoin="round"/><path d="M226 84h28l22 26h-50z" fill="rgba(3,240,186,.18)"/><circle cx="72" cy="156" r="20" fill="#030303" stroke="#03f0ba" stroke-width="6"/><circle cx="246" cy="156" r="20" fill="#030303" stroke="#03f0ba" stroke-width="6"/><path d="M48 74h70M48 96h110M48 118h86" stroke="#2a3a35" stroke-width="8" stroke-linecap="round"/><path d="M0 182h320" stroke="#1d2a27" stroke-width="4"/></svg>};

sub hero_photo {
  return -e "$PUB/assets/brand/hero.jpg"
    ? qq{<div class="photo"><img src="/assets/brand/hero.jpg" alt="Ekipa RevSerwis przy busie" width="800" height="860">} . rating_boxes() . '</div>'
    : qq{<div class="photo"><div class="ph">$VAN</div>} . rating_boxes() . '</div>';
}

sub svc_rows {
  my (%o) = @_;
  my $html = '';
  for my $s (@SERVICES) {
    my $href = $o{city} ? "/$s->{city}-$o{city}.html" : "/$s->{page}";
    my $q = "/wycena.html?usluga=$s->{form}" . ($o{city} ? '&amp;miasto=' . urlenc($C{$o{city}}{name}) : '');
    my $scope = join '', map { '<span class="chip">' . esc($_) . '</span>' } @{ $s->{scope} };
    my $name = $o{city} ? "$s->{h1city} $C{$o{city}}{name}" : $s->{name};
    $html .= qq{<div class="svc-row"><div class="svc-ic"><i class="fa-solid $s->{icon}" aria-hidden="true"></i></div><div><h3><a href="$href">$name</a></h3><p>$s->{short}</p></div><div class="scope">$scope</div><a class="btn btn-ghost btn-sm go" href="$q">Wyceń</a></div>};
  }
  return qq{<div class="svc">$html</div>};
}

# ------------------------------------------------------------------
# Mapa Polski
# ------------------------------------------------------------------
sub map_svg {
  my (%o) = @_;
  my $paths = '';
  for my $l (split /\n/, $MAP_PATHS) {
    next unless $l =~ /^<path data-woj="([^"]+)"/;
    my $n = $1; my $cls = ($n eq 'pomorskie' || $n eq 'zachodniopomorskie') ? 'home' : 'partner';
    (my $x = $l) =~ s/<path /<path class="$cls" /; $x =~ s#/>$#><title>woj. $n — @{[ $cls eq 'home' ? 'z bazy w Słupsku' : 'z partnerami' ]}</title></path>#;
    $paths .= $x;
  }
  my ($sx, $sy) = (295.3, 76.9);
  my $k = cos(52 * 3.14159265 / 180); my $sc = 1000 / ((24.25 - 14.0) * $k);
  my $pt = sub { my ($lon, $lat) = @_; return (($lon - 14) * $k * $sc, (54.95 - $lat) * $sc); };
  my $labels = '';
  if ($o{big}) {
    my @c = (['Gdańsk', 18.6466, 54.352, 1, -78], ['Szczecin', 14.5528, 53.4285, 1, 9], ['Koszalin', 16.1714, 54.1944, 1, 9], ['Lębork', 17.75, 54.54, 1, 9],
             ['Warszawa', 21.0122, 52.2297], ['Poznań', 16.9252, 52.4064], ['Wrocław', 17.0385, 51.1079], ['Kraków', 19.945, 50.0647], ['Łódź', 19.456, 51.7592], ['Bydgoszcz', 18.0084, 53.1235], ['Olsztyn', 20.4801, 53.7784], ['Białystok', 23.1688, 53.1325], ['Lublin', 22.5684, 51.2465], ['Rzeszów', 22.0047, 50.0412], ['Katowice', 19.0238, 50.2649], ['Zielona Góra', 15.5064, 51.9356], ['Kielce', 20.6286, 50.8661], ['Opole', 17.9213, 50.6751], ['Gorzów Wlkp.', 15.2288, 52.7368], ['Piła', 16.7383, 53.1514]);
    for my $c (@c) {
      my ($x, $y) = $pt->($c->[1], $c->[2]); my $home = $c->[3]; my $dx = $c->[4] // 9;
      $labels .= sprintf(q{<circle cx="%.1f" cy="%.1f" r="5" fill="%s"/><text x="%.1f" y="%.1f" font-family="Plus Jakarta Sans,sans-serif" font-weight="700" font-size="17" fill="%s">%s</text>}, $x, $y, $home ? '#03241b' : '#8fa7a1', $x + $dx, $y + 6, $home ? '#03241b' : '#cfd6d4', $c->[0]);
    }
  }
  return qq{<svg class="pl" viewBox="-20 -20 1040 991" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="mapT"><title id="mapT">Mapa obszaru działania RevSerwis: województwa pomorskie i zachodniopomorskie z bazy w Słupsku, reszta Polski z partnerami</title>$paths}
    . qq{<circle cx="$sx" cy="$sy" r="34" fill="rgba(3,240,186,.2)"/><circle cx="$sx" cy="$sy" r="13" fill="#030303" stroke="#03f0ba" stroke-width="5"/>}
    . sprintf(q{<rect x="%.1f" y="%.1f" width="124" height="36" rx="10" fill="#030303"/><text x="%.1f" y="%.1f" text-anchor="middle" font-family="Plus Jakarta Sans,sans-serif" font-weight="800" font-size="19" fill="#fff">Baza Słupsk</text>}, $sx - 62, $sy - 78, $sx, $sy - 54)
    . $labels . '</svg>';
}

my $LEGEND = qq{<div class="legend"><div><span class="sw home"></span><div><b>Pomorskie i zachodniopomorskie</b><span>Obsługujemy sami, z bazy w Słupsku. W okolicach Słupska często tego samego dnia.</span></div></div><div><span class="sw partner"></span><div><b>Pozostałe 14 województw</b><span>Realizujemy z firmami partnerskimi. Masz jeden kontakt i jedną fakturę od RevSerwis.</span></div></div><div><span class="sw abroad"></span><div><b>Za granicą</b><span>Przeprowadzki i transport do Niemiec, Skandynawii, Holandii, Belgii i Wielkiej Brytanii.</span></div></div></div>};

# ------------------------------------------------------------------
# Opinie
# ------------------------------------------------------------------
my %MONTH = ('01' => 'styczeń', '02' => 'luty', '03' => 'marzec', '04' => 'kwiecień', '05' => 'maj', '06' => 'czerwiec', '07' => 'lipiec', '08' => 'sierpień', '09' => 'wrzesień', '10' => 'październik', '11' => 'listopad', '12' => 'grudzień');
sub review_cards {
  my (%o) = @_;
  my @list = grep { $_->{text} || (!$o{service} && !$o{limit}) } @{ $R->{reviews} };
  @list = grep { !$o{service} || ($_->{service} // '') eq $o{service} } @list if $o{service};
  @list = @list[0 .. $o{limit} - 1] if $o{limit} && @list > $o{limit};
  my $h = '';
  for my $r (@list) {
    my ($y, $m) = split /-/, $r->{date};
    my $when = "$MONTH{$m} $y" . ($r->{city} ? " · $r->{city}" : '');
    my $src = $r->{src} eq 'google' ? '<i class="fa-brands fa-google"></i>Google' : '<span class="fixly">F</span>Fixly';
    my $tag = $r->{service} ? '<div class="tag"><span class="chip">' . esc($r->{service}) . '</span></div>' : '';
    my $ini = uc substr($r->{author}, 0, 1);
    $h .= qq{<article class="rev" data-src="$r->{src}"><header><span class="av" aria-hidden="true">$ini</span><div><b>} . esc($r->{author}) . qq{</b><small>$when</small></div><span class="s">$src</span></header><div class="stars" aria-label="Ocena 5 na 5">★★★★★</div><p>} . esc($r->{text} || 'Ocena 5 na 5, bez komentarza.') . qq{</p>$tag</article>};
  }
  return $h;
}
sub reviews_section {
  my (%o) = @_;
  my $total = $R->{google}{count} + $R->{fixly}{count};
  my $tabs = $o{tabs} ? qq{<div class="tabs" role="group" aria-label="Źródło opinii"><button type="button" data-rev="all" aria-pressed="true">Wszystkie ($total)</button><button type="button" data-rev="google" aria-pressed="false"><i class="fa-brands fa-google"></i>Google ($R->{google}{count})</button><button type="button" data-rev="fixly" aria-pressed="false"><span class="fixly">F</span>Fixly ($R->{fixly}{count})</button></div>} : '';
  my $cards = review_cards(%o);
  return qq{<section class="sec tight" id="opinie"><div class="wrap"><div class="sec-head"><div><h2 class="h2">$o{title}</h2><p class="lead">Średnia 5,0 z $total opinii w Google i na Fixly. Pokazujemy je bez wybierania i bez edycji.</p></div>$tabs</div><div class="revs">$cards</div><div class="ctas" style="justify-content:center;margin-top:12px"><a class="btn btn-ghost" href="$R->{google}{url}" rel="noopener" target="_blank"><i class="fa-brands fa-google"></i>Opinie w Google</a><a class="btn btn-ghost" href="$R->{fixly}{url}" rel="noopener" target="_blank"><span class="fixly">F</span>Profil na Fixly</a></div></div></section>};
}

sub realizations_section {
  my (%o) = @_;
  my $more = $o{more} ? qq{<a class="btn btn-ghost" href="/realizacje.html#realizacje">Wszystkie realizacje</a>} : '';
  my $lim = $o{limit} || 60;
  return qq{<section class="sec tight" id="realizacje"><div class="wrap"><div class="sec-head"><div><h2 class="h2">Realizacje</h2><p class="lead">Zdjęcia przed i po z naszych zleceń.</p></div>$more</div><div class="real" data-realizacje data-limit="$lim" @{[ $o{service} ? 'data-service="' . esc($o{service}) . '"' : '' ]}><div class="empty-box" style="grid-column:1/-1">Ładujemy realizacje…</div></div></div></section>};
}

sub trips_section {
  return qq{<section class="sec band"><div class="wrap split"><div><h2 class="h2">Po drodze.<br>Taniej, bo i tak jedziemy.</h2><p class="lead" style="margin-top:18px">Nasze busy często wracają z tras z wolnym miejscem. Jeśli jedziemy w Twoją stronę, przewieziemy meble, paczki czy ładunek dużo taniej niż osobny kurs.</p><div class="ctas" style="margin-top:28px"><a class="btn btn-mint" href="/po-drodze.html">Zobacz wszystkie trasy</a><a class="btn btn-ghost" href="/wycena.html?usluga=transport">Zapytaj o swoją trasę</a></div></div><div class="trips" data-trips data-limit="3"><div class="trip-empty">Ładujemy najbliższe trasy…</div></div></div></section>};
}

# ------------------------------------------------------------------
# Strona główna
# ------------------------------------------------------------------
{
  my $faq = [['Ile czeka się na wycenę?', 'Do 24 godzin od wysłania formularza. Zwykle odpowiadamy szybciej, często w godzinę.'], ['Czy wycena jest bezpłatna?', 'Tak. Wycena na podstawie formularza jest bezpłatna i do niczego nie zobowiązuje.'], ['Jak przyjmujecie płatność?', 'Gotówką, przelewem albo BLIK-iem. Wystawiamy paragon lub fakturę VAT.'], ['Gdzie działacie?', 'Województwo pomorskie i zachodniopomorskie obsługujemy sami, z bazy w Słupsku. Resztę Polski i wyjazdy za granicę realizujemy z partnerami.']];
  my ($faqh, $faqld) = faq_html($faq);
  my $body = qq{
<section class="hero"><div class="wrap">
  <div>
    <h1 class="h1">Przeprowadzki, opróżnianie i wywóz.<span>Słupsk, całe Pomorze i cała Polska.</span></h1>
    <p class="lead">Opisz, co jest do zrobienia. Dokładną wycenę wyślemy do 24 godzin, bez zgadywania i bez ukrytych dopłat.</p>
    <div class="ctas"><a class="btn btn-mint" href="/wycena.html">Wyceń zlecenie</a><a class="btn btn-ghost" href="tel:$TELH"><i class="fa-solid fa-phone"></i>Zadzwoń</a><a class="btn btn-wa" href="$WA" rel="noopener" target="_blank"><i class="fa-brands fa-whatsapp"></i>WhatsApp</a></div>
    <div class="promise"><span><i class="fa-solid fa-clock"></i>Wycena do 24 h</span><span><i class="fa-solid fa-file-invoice"></i>Faktura VAT</span><span><i class="fa-solid fa-recycle"></i>Legalna utylizacja</span></div>
  </div>
  @{[ hero_photo() ]}
</div></section>
<section class="sec" id="uslugi"><div class="wrap">
  <div class="sec-head"><h2 class="h2">Sześć usług.<br>Każdą robimy dobrze.</h2><p class="lead">Wybierz usługę, żeby zobaczyć zakres i wypełnić formularz wyceny dopasowany właśnie do niej.</p></div>
  @{[ svc_rows() ]}
</div></section>
@{[ trips_section() ]}
<section class="sec"><div class="wrap split" style="grid-template-columns:1fr 1fr">
  <div><h2 class="h2">Pomorze z bazy.<br>Polska z partnerami.</h2>$LEGEND<a class="btn btn-ghost" style="margin-top:30px" href="/obszar-dzialania.html">Pełna mapa i lista miast</a></div>
  <div>@{[ map_svg() ]}</div>
</div></section>
<section class="sec tight"><div class="wrap">
  <div class="sec-head"><div><h2 class="h2">Dla firm i instytucji</h2><p class="lead">Stała współpraca na umowę ramową: zarządcy nieruchomości, deweloperzy, sklepy, hotele i biura.</p></div><a class="btn btn-mint" href="/dla-firm.html">Oferta dla firm</a></div>
  <div class="grid2">
    <div class="card"><h3 class="h3">Z kim pracujemy</h3><div class="seg">
      <div><b>Zarządcy i wspólnoty</b><span>Wywóz gabarytów, opróżnianie lokali po eksmisji.</span></div><div><b>Deweloperzy i budowy</b><span>Rozbiórki, skuwanie, wywóz gruzu.</span></div>
      <div><b>Sklepy meblowe i AGD</b><span>Dowóz z wniesieniem, rozliczenie za kurs.</span></div><div><b>Hotele i pensjonaty</b><span>Wymiana wyposażenia i wywóz przed sezonem.</span></div>
      <div><b>Biura i firmy</b><span>Przeprowadzki biur w weekend, bez przestoju.</span></div><div><b>Biura nieruchomości</b><span>Szybkie opróżnienie mieszkania przed sprzedażą.</span></div></div></div>
    <div class="card"><h3 class="h3">Co dostajesz</h3><div class="terms">
      <div><i class="fa-solid fa-file-signature"></i><div><b>Umowa ramowa i stały cennik</b><span>Znasz cenę każdej usługi przed zleceniem.</span></div></div>
      <div><i class="fa-solid fa-user-tie"></i><div><b>Jeden opiekun</b><span>Jeden numer telefonu do wszystkich zleceń.</span></div></div>
      <div><i class="fa-solid fa-receipt"></i><div><b>Zbiorcza faktura miesięczna</b><span>Z odroczonym terminem płatności.</span></div></div>
      <div><i class="fa-solid fa-camera"></i><div><b>Raport ze zdjęciami</b><span>Zdjęcia przed i po każdym zleceniu.</span></div></div></div></div>
  </div>
</div></section>
@{[ reviews_section(title => 'Opinie klientów', tabs => 1, limit => 9) ]}
@{[ realizations_section(limit => 3, more => 1) ]}
<section class="sec tight"><div class="wrap" style="max-width:900px"><h2 class="h2" style="margin-bottom:24px">Najczęstsze pytania</h2>$faqh</div></section>
@{[ final_cta() ]}
};
  # 2027: nowa strona główna z szablonu home-2027.html (hero z animowanym busem; pasek i cennik z RevMi)
  my $tpl = slurp("$DIR/home-2027.html"); utf8::decode($tpl);
  $tpl =~ s/\A<!--.*?-->\n//s;
  my $frag = sub { my $s = slurp("$DIR/$_[0]"); utf8::decode($s); $s };
  my @revs = grep { $_->{text} } @{ $R->{reviews} };
  my $srcname = sub { $_[0]{src} eq 'google' ? 'Google' : 'Fixly' };
  my $short = sub { my $t = $_[0]; $t =~ s/\s+/ /g; if (length($t) > 170) { $t = substr($t, 0, 170); $t =~ s/\s+\S*$//; $t .= '…'; } $t };
  my @car = grep { length($_->{text}) >= 60 } @revs; @car = @car[0 .. 4] if @car > 5;
  my $carjson = JSON::PP->new->canonical->encode([ map { { text => $short->($_->{text}), author => $_->{author}, meta => $srcname->($_) . ($_->{service} ? " · $_->{service}" : '') } } @car ]);
  $carjson =~ s#</#<\\/#g;
  my ($cards, $more) = ('', '');
  my @all = (@revs, grep { !$_->{text} } @{ $R->{reviews} });
  for my $i (0 .. $#all) {
    my $r = $all[$i];
    my ($y, $m) = split /-/, $r->{date};
    my $txt = $i < 4 ? $short->($r->{text}) : ($r->{text} || 'Ocena 5 na 5, bez komentarza.');
    my $card = '<div class="rev"><span class="q">“</span><p>' . esc($txt) . '</p>' . ($r->{service} ? '<span class="chip" style="align-self:flex-start">' . esc($r->{service}) . '</span>' : '')
      . '<footer><span class="av">' . esc(uc substr($r->{author}, 0, 1)) . '</span><div><b>' . esc($r->{author}) . '</b><small>' . $srcname->($r) . " · $MONTH{$m} $y</small></div><span class=\"s\">★★★★★</span></footer></div>";
    $i < 4 ? ($cards .= $card) : ($more .= $card);
  }
  my $hfaq = [@$faq[0, 1], ['Czy cena może się zmienić na miejscu?', 'Nie, jeśli zakres zgadza się z opisem w formularzu. Obowiązuje cena z wyceny, którą dostajesz na piśmie przed zleceniem.'], @$faq[2 .. $#$faq],
    ['Czy opróżniacie lokale po pożarze i zalaniu?', 'Tak, mieszkania, domy, piwnice i lokale firmowe. Wynosimy zniszczone rzeczy, zrywamy podłogi, skuwamy tynki i wywozimy odpady. Po pożarze zaczynamy, gdy służby dopuszczą budynek do wejścia.'],
    ['Czy obsługujecie firmy na stałe?', 'Tak. Podpisujemy umowę ramową ze stałym cennikiem i jednym opiekunem, a na koniec miesiąca wystawiamy zbiorczą fakturę VAT.']];
  my ($hfaqh, $hfaqld) = faq_html($hfaq);
  $hfaqh =~ s/<details>/<details open>/;
  my $first = $car[0] || { text => '', author => '', src => 'google' };
  my $mnav = join '', map { qq{<a href="/$_->{page}"><i class="fa-solid $_->{icon}"></i>$_->{name}</a>} } @SERVICES;
  $mnav .= join '', map { qq{<a href="/$_->[0]"><i class="fa-solid fa-angle-right"></i>$_->[1]</a>} } grep { $_->[2] ne 'uslugi' } @NAV;
  my %v = (
    TEL => $TEL, TELH => $TELH, WA => $WA, MAIL => $MAIL, VER => $VER, YEAR => (localtime)[5] + 1900,
    SKY => $frag->('home27-sky.svgfrag'), SCENE => $frag->('home27-scene.svgfrag'), MAP => map_svg(),
    GURL => $R->{google}{url}, FURL => $R->{fixly}{url}, GCOUNT => $R->{google}{count}, FCOUNT => $R->{fixly}{count}, TOTAL => $R->{google}{count} + $R->{fixly}{count},
    RV_TEXT => esc($short->($first->{text})), RV_NAME => esc($first->{author}), RV_AV => esc(uc substr($first->{author}, 0, 1)),
    RV_META => esc($srcname->($first) . ($first->{service} ? " · $first->{service}" : '')), RV_DOTS => join('', map { $_ ? '<i></i>' : '<i class="on"></i>' } 0 .. $#car), RV_JSON => $carjson,
    REV_CARDS => $cards, REV_MORE => $more, FAQ => $hfaqh, MNAV => $mnav, NCITIES => scalar(@ORDER),
    FIRMFOOT => $B2B_FOOT,
    FSVC => join('', map { qq{<li><a href="/$_->{page}">$_->{name}</a></li>} } @SERVICES),
    CITIES => join(' · ', map { qq{<a href="/uslugi-$_.html">$C{$_}{name}</a>} } @ORDER),
  );
  $tpl =~ s/\{\{([A-Z_]+)\}\}/exists $v{$1} ? $v{$1} : die "home-2027.html: brak wartości $1\n"/ge;
  out('index.html', head(path => 'index.html', title => 'RevSerwis — przeprowadzki, opróżnianie, transport i wywóz | Słupsk i cała Polska',
    desc => 'Przeprowadzki, opróżnianie mieszkań, transport z wniesieniem, odbiór odpadów, rozbiórki i przewóz osób. Baza w Słupsku, pomorskie i zachodniopomorskie, cała Polska z partnerami. Wycena do 24 h.',
    ld => [$ORG, $hfaqld], css => qq{<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght\@400;700&display=swap"><link rel="stylesheet" href="/assets/home27.css?v=$VER">}) . $tpl);
  $body = undef;
}

# ------------------------------------------------------------------
# Strony usług
# ------------------------------------------------------------------
for my $s (@SERVICES) {
  my ($cr, $crld) = crumbs([$s->{name}, '']);
  my ($faqh, $faqld) = faq_html($s->{faq});
  my $inc = join '', map { '<li>' . esc($_) . '</li>' } @{ $s->{includes} };
  my $cities = join '', map { qq{<a class="chip" href="/$s->{city}-$_.html">$C{$_}{name}</a>} } @ORDER;
  my $things = join '', map { qq{<a class="chip" href="/$_->{slug}.html"><i class="fa-solid $_->{icon}" style="color:var(--mint)"></i>$_->{name}</a>} } grep { $_->{service} eq $s->{key} } @THINGS;
  my $tplaces = join '', map { qq{<a class="chip" href="/uslugi-$_->{slug}.html">$_->{name}</a>} } @PLACES;
  my $others = join '', map { qq{<a class="chip" href="/$_->{page}"><i class="fa-solid $_->{icon}" style="color:var(--mint)"></i>$_->{name}</a>} } grep { $_ ne $s } @SERVICES;
  my $svcld = { '@context' => 'https://schema.org', '@type' => 'Service', name => $s->{name}, serviceType => $s->{name}, provider => { '@id' => "$BASE/#organization" }, areaServed => [ map { { '@type' => 'City', name => $C{$_}{name} } } @ORDER ], url => "$BASE/$s->{page}" };
  my $revsvc = { przeprowadzki => 'Przeprowadzki', oproznianie => 'Opróżnianie', transport => 'Transport', odpady => 'Odbiór odpadów', rozbiorki => '', przewoz => 'Przewóz osób' }->{ $s->{key} };
  my $revs = $revsvc ? review_cards(service => $revsvc, limit => 3) : '';
  my $body = qq{
$cr
<section class="page-hero"><div class="wrap twocol">
  <div><h1 class="h1">$s->{name}</h1><p class="lead">$s->{lead}</p>
    <div class="ctas"><a class="btn btn-mint" href="/wycena.html?usluga=$s->{form}">Wyceń: $s->{name}</a><a class="btn btn-ghost" href="tel:$TELH"><i class="fa-solid fa-phone"></i>$TEL</a></div>
    <div class="scope" style="margin-top:26px">@{[ join '', map { '<span class="chip">' . esc($_) . '</span>' } @{ $s->{scope} } ]}</div></div>
  <aside><div class="card"><h2 class="h3" style="margin-bottom:12px">Jak to działa</h2><div class="terms" style="margin-top:0">
    <div><i class="fa-solid fa-list-check"></i><div><b>Opisujesz zlecenie</b><span>Formularz pyta o wszystko, co wpływa na cenę.</span></div></div>
    <div><i class="fa-solid fa-clock"></i><div><b>Wycena do 24 h</b><span>SMS z ceną i link do panelu klienta.</span></div></div>
    <div><i class="fa-solid fa-circle-check"></i><div><b>Akceptujesz jednym kliknięciem</b><span>Potwierdzamy termin i przyjeżdżamy.</span></div></div></div></div></aside>
</div></section>
<section class="sec tight" style="padding-top:56px"><div class="wrap twocol">
  <div class="prose"><h2 style="margin-top:0">Co obejmuje usługa</h2><ul>$inc</ul>
    <h2>Pytania</h2>$faqh</div>
  <aside>@{[ $revs ? qq{<div><h2 class="h3" style="margin-bottom:12px">Co mówią klienci</h2>$revs</div>} : '' ]}</aside>
</div></section>
@{[ realizations_section(service => $s->{name}, limit => 3, more => 1) ]}
<section class="sec tight"><div class="wrap">@{[ $things ? qq{<h2 class="h3" style="margin-bottom:14px">Najczęściej zamawiane</h2><div class="linkgrid" style="margin-bottom:34px">$things</div>} : '' ]}
  <h2 class="h3" style="margin-bottom:14px">$s->{h1city} w Twoim mieście</h2><div class="linkgrid">$cities</div>
  <h2 class="h3" style="margin:34px 0 14px">Mniejsze miejscowości i gminy</h2><div class="linkgrid">$tplaces</div>
  <h2 class="h3" style="margin:34px 0 14px">Inne usługi</h2><div class="linkgrid">$others</div></div></section>
@{[ final_cta("Wyceń: $s->{name}", "/wycena.html?usluga=$s->{form}") ]}
};
  out($s->{page}, page(path => $s->{page}, active => 'uslugi', title => "$s->{title} | RevSerwis", desc => "$s->{lead} Słupsk, Pomorze i cała Polska.", ld => [$svcld, $crld, $faqld], body => $body));
}

# Wszystkie usługi
{
  my ($cr, $crld) = crumbs(['Usługi', '']);
  out('uslugi.html', page(path => 'uslugi.html', active => 'uslugi', title => 'Usługi RevSerwis — przeprowadzki, opróżnianie, transport, odpady, rozbiórki, przewóz osób', desc => 'Sześć usług RevSerwis: przeprowadzki, opróżnianie, transport z wniesieniem, odbiór odpadów, rozbiórki i skuwanie oraz przewóz osób. Wycena do 24 h.', ld => [$crld],
    body => qq{$cr<section class="page-hero"><div class="wrap"><h1 class="h1">Usługi</h1><p class="lead">Robimy sześć rzeczy i każdą dobrze. Wybierz usługę, żeby zobaczyć zakres i wycenić zlecenie.</p></div></section><section class="sec tight" style="padding-top:40px"><div class="wrap">@{[ svc_rows() ]}</div></section>@{[ final_cta() ]}}));
}


# ------------------------------------------------------------------
# Obszar działania
# ------------------------------------------------------------------
{
  my ($cr, $crld) = crumbs(['Obszar działania', '']);
  my @homec = grep { home_region($C{$_}) } @ORDER;
  my @partc = grep { !home_region($C{$_}) } @ORDER;
  my $hc = join '', map { qq{<a class="chip" href="/uslugi-$_.html">$C{$_}{name}</a>} } @homec;
  my $plc = join '', map { qq{<a class="chip" href="/uslugi-$_->{slug}.html">$_->{name}</a>} } @PLACES;
  my $pc = join '', map { qq{<a class="chip" href="/uslugi-$_.html">$C{$_}{name}</a>} } @partc;
  my $body = qq{
$cr
<section class="page-hero" style="border:0;padding-bottom:28px"><div class="wrap"><h1 class="h1">Obszar działania</h1><p class="lead">Pomorskie i zachodniopomorskie obsługujemy sami, z bazy w Słupsku. Resztę Polski i wyjazdy za granicę realizujemy z firmami partnerskimi, a Ty masz jeden kontakt i jedną fakturę.</p></div></section>
<section class="wrap mapgrid" style="padding-bottom:80px">
  <div class="mapbox">@{[ map_svg(big => 1) ]}<div class="abroad"><span><i class="fa-solid fa-earth-europe"></i>Niemcy</span><span><i class="fa-solid fa-earth-europe"></i>Skandynawia</span><span><i class="fa-solid fa-earth-europe"></i>Holandia i Belgia</span><span><i class="fa-solid fa-earth-europe"></i>Wielka Brytania</span></div></div>
  <div class="side">
    <div class="zone"><h2 class="h3" style="display:flex;gap:12px;align-items:center"><span class="sw home" style="margin:0"></span>Z bazy w Słupsku</h2><p>Województwo pomorskie i zachodniopomorskie w całości. Nasza ekipa i nasze busy.</p>
      <ul><li><i class="fa-solid fa-bolt"></i>Okolice Słupska: często tego samego dnia</li><li><i class="fa-solid fa-route"></i>Reszta regionu: zwykle w 1–3 dni</li><li><i class="fa-solid fa-hammer"></i>Wszystkie 6 usług, także rozbiórki</li></ul>
      <div class="cities">$hc</div>
      <p style="margin-top:14px"><b>Mniejsze miejscowości i gminy:</b></p><div class="cities">$plc</div></div>
    <div class="zone"><h2 class="h3" style="display:flex;gap:12px;align-items:center"><span class="sw partner" style="margin:0"></span>Z partnerami</h2><p>Pozostałe 14 województw: przeprowadzki, transport i opróżnianie w całej Polsce.</p>
      <ul><li><i class="fa-solid fa-user-check"></i>Jeden opiekun z RevSerwis</li><li><i class="fa-solid fa-receipt"></i>Jedna faktura, nasze warunki</li><li><i class="fa-solid fa-camera"></i>Zdjęcia i raport z realizacji</li></ul>@{[ $pc ? qq{<div class="cities">$pc</div>} : '' ]}</div>
    <div class="zone"><h2 class="h3" style="display:flex;gap:12px;align-items:center"><span class="sw abroad" style="margin:0"></span>Za granicą</h2><p>Przeprowadzki i transport do Europy, z zabezpieczeniem ładunku i planem trasy.</p></div>
    <a class="btn btn-mint" href="/wycena.html">Wyceń zlecenie</a>
  </div>
</section>
};
  out('obszar-dzialania.html', page(path => 'obszar-dzialania.html', active => 'obszar', title => 'Obszar działania — pomorskie, zachodniopomorskie i cała Polska | RevSerwis',
    desc => 'Mapa obszaru działania RevSerwis: województwo pomorskie i zachodniopomorskie z bazy w Słupsku, pozostałe 14 województw z partnerami oraz wyjazdy za granicę.', ld => [$crld], body => $body));
}

# ------------------------------------------------------------------
# Dla firm
# ------------------------------------------------------------------
{
  my ($cr, $crld) = crumbs(['Dla firm', '']);
  my $faq = [
    ['Czy podpisujecie umowy ramowe?', 'Tak. Ustalamy stały cennik, zakres usług, czas reakcji i sposób rozliczenia, a potem zlecasz prace jednym telefonem lub mailem.'],
    ['Jak wygląda rozliczenie?', 'Fakturą VAT za każde zlecenie albo zbiorczą fakturą miesięczną z odroczonym terminem płatności.'],
    ['Czy obsługujecie firmy spoza Pomorza?', 'Tak. Pomorskie i zachodniopomorskie realizujemy sami, resztę Polski z partnerami, na tych samych warunkach i z jednym opiekunem.'],
    ['Czy dostanę potwierdzenie utylizacji?', 'Tak, przy odbiorze odpadów od firm wystawiamy potwierdzenie przekazania do utylizacji.'],
    ['Potrzebuję ekipy na jutro. Co zrobić?', 'Zadzwoń zamiast wypełniać formularz. Od razu powiemy, czy mamy wolną ekipę na rozładunek, przeładunek lub noszenie.'],
    ['Czy można zlecić kilka usług naraz?', 'Tak. Rozładunek, wniesienie, montaż i wywóz starego wyposażenia łączymy w jednym zleceniu i na jednej fakturze.']
  ];
  my ($faqh, $faqld) = faq_html($faq);
  my $svc = join '', map {
    my $s = $_; my $scope = join '', map { '<span class="chip">' . esc($_->[0]) . '</span>' } @{ $s->{variants} };
    qq{<div class="svc-row"><div class="svc-ic"><i class="fa-solid $s->{icon}" aria-hidden="true"></i></div><div><h3><a href="/$s->{slug}.html">} . esc($s->{name}) . '</a></h3><p>' . esc($s->{short}) . qq{</p></div><div class="scope">$scope</div><a class="btn btn-ghost btn-sm go" href="/$s->{slug}.html">Zobacz</a></div>};
  } @B2B;
  my $ind = join '', map { qq{<a class="ind" href="/$_->{slug}.html"><i class="fa-solid $_->{icon}" aria-hidden="true"></i><span><b>} . esc($_->{name}) . '</b><small>' . esc($_->{short}) . '</small></span></a>' } @BRANZE;
  my $local = join '', map { my $s = $_; map { qq{<a class="chip" href="/$s->{slug}-$_.html">} . esc("$s->{name} $C{$_}{name}") . '</a>' } @B2B_CITIES } grep { $_->{cities} } @B2B;
  my $form = slurp("$DIR/b2b-form.html"); utf8::decode($form);
  my $opts = join '', map { qq{<option data-slug="$_->[1]">} . esc($_->[0]) . '</option>' } ((map { [$_->{name}, $_->{slug}] } @B2B), ['Przeprowadzka firmy', 'przeprowadzka-biura'], ['Kilka usług / inne', 'inne']);
  $form =~ s/\{\{OPTIONS\}\}/$opts/;
  my $itemld = { '@context' => 'https://schema.org', '@type' => 'ItemList', name => 'Usługi dla firm', itemListElement => [ map { { '@type' => 'ListItem', position => $_ + 1, name => $B2B[$_]{name}, url => "$BASE/$B2B[$_]{slug}.html" } } 0 .. $#B2B ] };
  my $body = qq{
$cr
<section class="page-hero"><div class="wrap twocol">
  <div><h1 class="h1">Usługi dla firm i instytucji</h1><p class="lead">Rozładunki tirów, przeładunki, wniesienie towaru, montaż, przeprowadzki i wywóz. Jedna ekipa, jeden opiekun i jedna faktura, na Pomorzu i w całej Polsce.</p>
    <div class="ctas"><a class="btn btn-mint" href="#zapytanie">Zapytaj o ofertę</a><a class="btn btn-ghost" href="tel:$TELH"><i class="fa-solid fa-phone"></i>$TEL</a><a class="btn btn-ghost" href="/oferta-revserwis-dla-firm.pdf" target="_blank" rel="noopener"><i class="fa-solid fa-file-pdf"></i>Oferta PDF</a></div></div>
  <aside><div class="card"><h2 class="h3" style="margin-bottom:6px">Masz konto firmowe?</h2><p class="muted small" style="margin-bottom:14px">Hotele, biura nieruchomości i deweloperzy, którym nadaliśmy dostęp, logują się e-mailem.</p><a class="btn btn-ghost" style="width:100%" href="/konto-firma.html">Panel firmy</a></div></aside>
</div></section>
<section class="sec tight" id="uslugi" style="padding-top:56px"><div class="wrap"><h2 class="h2" style="margin-bottom:28px">Co robimy dla firm</h2><div class="svc">$svc</div>
  <h2 class="h3" style="margin:34px 0 14px">Zlecisz nam też</h2><div class="linkgrid"><a class="chip" href="/przeprowadzka-biura.html">Przeprowadzka biura i firmy</a><a class="chip" href="/transport.html">Transport z wniesieniem</a><a class="chip" href="/rozbiorki.html">Rozbiórki i skuwanie</a><a class="chip" href="/odbior-odpadow.html">Odbiór odpadów</a><a class="chip" href="/przewozy-osob.html">Przewóz pracowników i gości</a></div>
</div></section>
<section class="sec tight" id="branze"><div class="wrap"><div class="sec-head"><div><h2 class="h2">Oferta dla Twojej branży</h2><p class="lead">Wybierz branżę, żeby zobaczyć typowe zlecenia i przykładowy przebieg prac.</p></div></div><div class="inds">$ind</div></div></section>
<section class="sec tight" id="wspolpraca"><div class="wrap"><h2 class="h2" style="margin-bottom:28px">Trzy sposoby współpracy</h2><div class="grid3">
  <div class="card"><h3 class="h3" style="margin-bottom:8px">Jedno zlecenie</h3><p class="muted">Dostawa, przeprowadzka albo likwidacja lokalu. Wycena całego zlecenia, termin i faktura VAT po wykonaniu. Bez umowy na przyszłość.</p></div>
  <div class="card"><h3 class="h3" style="margin-bottom:8px">Stałe terminy</h3><p class="muted">Rozładunek w każdy wtorek, gabaryty raz w miesiącu. Ustalony dzień, zakres i stawka, a na koniec miesiąca jedna faktura.</p></div>
  <div class="card"><h3 class="h3" style="margin-bottom:8px">Umowa ramowa</h3><p class="muted">Cennik, czas reakcji i zasady rozliczeń na piśmie. Zlecasz telefonem lub mailem, kiedy czegoś potrzebujesz.</p></div>
</div></div></section>
<section class="sec tight"><div class="wrap grid2">
  <div class="card"><h2 class="h3">Co dostajesz</h2><div class="terms">
    <div><i class="fa-solid fa-user-tie"></i><div><b>Jeden opiekun</b><span>Jeden numer telefonu i jeden mail do wszystkich zleceń.</span></div></div>
    <div><i class="fa-solid fa-receipt"></i><div><b>Faktura VAT lub zbiorcza faktura miesięczna</b><span>Z odroczonym terminem płatności.</span></div></div>
    <div><i class="fa-solid fa-camera"></i><div><b>Raport ze zdjęciami</b><span>Zdjęcia przed i po każdym zleceniu.</span></div></div>
    <div><i class="fa-solid fa-recycle"></i><div><b>Potwierdzenie utylizacji</b><span>Dokumenty przekazania odpadów dla Twojej firmy.</span></div></div></div></div>
  <div class="card"><h2 class="h3">Jak zaczynamy współpracę</h2><div class="terms">
    <div><i class="fa-solid fa-comments"></i><div><b>Rozmowa</b><span>Opowiadasz, czego potrzebujesz i jak często.</span></div></div>
    <div><i class="fa-solid fa-file-lines"></i><div><b>Oferta</b><span>Przygotowujemy cenę i warunki dopasowane do Twojej firmy.</span></div></div>
    <div><i class="fa-solid fa-truck"></i><div><b>Pierwsze zlecenie</b><span>Sprawdzasz nas na jednej dostawie lub przeprowadzce.</span></div></div>
    <div><i class="fa-solid fa-file-signature"></i><div><b>Stała współpraca</b><span>Jeśli pasuje, podpisujemy umowę z czasem reakcji i cennikiem.</span></div></div></div></div>
</div></section>
<section class="sec tight" id="zapytanie"><div class="wrap twocol">
  $form
  <aside><h2 class="h3" style="margin-bottom:14px">Pytania firm</h2>$faqh</aside>
</div></section>
@{[ realizations_section(limit => 3, more => 1) ]}
<section class="sec tight"><div class="wrap"><h2 class="h3" style="margin-bottom:14px">Dla firm w Twoim mieście</h2><div class="linkgrid">$local</div></div></section>
};
  my $html = page(path => 'dla-firm.html', active => 'firmy', title => 'Usługi dla firm — rozładunek tirów, montaż, przeprowadzki, wywóz | RevSerwis',
    desc => 'Usługi dla firm: rozładunek i przeładunek tirów, wniesienie, montaż, ekipa do noszenia, likwidacja lokali i stały odbiór gabarytów. Umowa ramowa, faktura VAT.', ld => [$crld, $faqld, $itemld], body => $body);
  $html =~ s{<a class="q" href="/wycena.html">}{<a class="q" href="#zapytanie">};
  out('dla-firm.html', $html);
}

# ------------------------------------------------------------------
# Opinie i realizacje
# ------------------------------------------------------------------
{
  my ($cr, $crld) = crumbs(['Opinie i realizacje', '']);
  my $body = qq{$cr<section class="page-hero"><div class="wrap"><h1 class="h1">Opinie i realizacje</h1><p class="lead">Wszystkie opinie z Google i Fixly oraz zdjęcia przed i po z naszych zleceń.</p><div style="margin-top:26px;max-width:520px;position:relative;height:120px">@{[ rating_boxes() ]}</div></div></section>}
    . realizations_section() . reviews_section(title => 'Opinie klientów', tabs => 1) . final_cta();
  out('realizacje.html', page(path => 'realizacje.html', active => 'opinie', title => 'Opinie i realizacje — 5,0 w Google i na Fixly | RevSerwis',
    desc => 'Opinie klientów RevSerwis z Google i Fixly (średnia 5,0) oraz zdjęcia przed i po z realizacji: przeprowadzki, opróżnianie, wywóz, rozbiórki.', ld => [$crld, $ORG], body => $body));
}

# ------------------------------------------------------------------
# Po drodze
# ------------------------------------------------------------------
{
  my ($cr, $crld) = crumbs(['Po drodze', '']);
  my $body = qq{
$cr
<section class="page-hero"><div class="wrap twocol">
  <div><h1 class="h1">Po drodze</h1><p class="lead">Nasze busy często wracają z tras z wolnym miejscem. Jeśli jedziemy w Twoją stronę, przewieziemy meble, paczki czy ładunek dużo taniej niż osobny kurs.</p></div>
  <aside><div class="card"><h2 class="h3" style="margin-bottom:12px">Jak to działa</h2><div class="terms" style="margin-top:0">
    <div><i class="fa-solid fa-route"></i><div><b>Wybierasz trasę</b><span>Lista kursów z wolnym miejscem w m³.</span></div></div>
    <div><i class="fa-solid fa-box"></i><div><b>Rezerwujesz miejsce</b><span>Podajesz, co przewozimy i ile to zajmie.</span></div></div>
    <div><i class="fa-solid fa-phone"></i><div><b>Potwierdzamy godzinę</b><span>Dzwonimy i ustalamy odbiór.</span></div></div></div></div></aside>
</div></section>
<section class="sec tight" style="padding-top:44px"><div class="wrap"><div class="trips" data-trips data-book><div class="trip-empty">Ładujemy trasy…</div></div>
  <div class="alert info" style="margin-top:22px"><i class="fa-solid fa-circle-info"></i><span>Nie ma Twojej trasy? <a href="/wycena.html?usluga=transport">Wyślij zapytanie o transport</a>, a damy znać, gdy będziemy jechać w Twoją stronę.</span></div></div></section>
<dialog class="card" id="bookDlg" style="max-width:560px;width:calc(100% - 32px);color:var(--text);margin:auto;border:1px solid var(--line2)">
  <form data-book-form novalidate><h2 class="h3" style="margin-bottom:4px">Rezerwacja miejsca</h2><p class="muted small" data-book-route style="margin-bottom:18px"></p>
    <div class="grid2" style="gap:12px"><div class="f"><label for="k-name">Imię i nazwisko <span class="req">*</span></label><input class="in" id="k-name" name="name" required maxlength="140" autocomplete="name"></div><div class="f"><label for="k-phone">Telefon <span class="req">*</span></label><input class="in" id="k-phone" name="phone" type="tel" required maxlength="40" autocomplete="tel"></div></div>
    <div class="f"><label for="k-vol">Ile miejsca (m³) <span class="req">*</span></label><input class="in" id="k-vol" name="volumeM3" type="number" min="0.25" step="0.25" required><small class="muted small">Kanapa to ok. 1,5 m³, lodówka ok. 1 m³, 10 kartonów ok. 1 m³.</small></div>
    <div class="f"><label for="k-from">Adres odbioru <span class="req">*</span></label><input class="in" id="k-from" name="pickupAddress" required maxlength="300"></div>
    <div class="f"><label for="k-to">Adres dostawy <span class="req">*</span></label><input class="in" id="k-to" name="dropAddress" required maxlength="300"></div>
    <div class="f"><label for="k-items">Co przewozimy? <span class="req">*</span></label><textarea class="ta" id="k-items" name="items" required maxlength="2000" placeholder="Np. kanapa 3-osobowa, 2 krzesła, 6 kartonów"></textarea></div>
    <div class="f"><label for="k-floor">Piętra i winda</label><input class="in" id="k-floor" name="floorInfo" maxlength="200" placeholder="Np. odbiór 3. piętro bez windy, dostawa parter"></div>
    <div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>
    <label class="check" style="margin-bottom:16px"><input type="checkbox" name="consent" required><span>Zgadzam się na kontakt w sprawie rezerwacji. <a href="/polityka-prywatnosci.html">Polityka prywatności</a></span></label>
    <div class="form-msg"></div><div class="ctas"><button class="btn btn-mint" type="submit">Rezerwuję miejsce</button><button class="btn btn-ghost" type="button" data-close>Anuluj</button></div></form>
</dialog>
@{[ final_cta() ]}
};
  out('po-drodze.html', page(path => 'po-drodze.html', active => 'podrodze', title => 'Po drodze — tańszy transport w wolnym miejscu w busie | RevSerwis',
    desc => 'Po drodze: wolne miejsce w busach RevSerwis na trasach po Polsce i Europie. Przewieziemy meble i ładunki taniej, bo i tak jedziemy w Twoją stronę.', ld => [$crld], body => $body));
}

# ------------------------------------------------------------------
# Kontakt
# ------------------------------------------------------------------
{
  my ($cr, $crld) = crumbs(['Kontakt', '']);
  my $body = qq{
$cr
<section class="page-hero"><div class="wrap"><h1 class="h1">Kontakt</h1><p class="lead">Najszybciej przez telefon albo WhatsApp. Wycenę zlecenia najlepiej zamówić formularzem: odpowiemy do 24 godzin.</p></div></section>
<section class="sec tight" style="padding-top:48px"><div class="wrap twocol">
  <div class="card"><h2 class="h3" style="margin-bottom:6px">Napisz do nas</h2><p class="muted small" style="margin-bottom:20px">Pytania, reklamacje i współpraca. Do wyceny użyj <a href="/wycena.html">formularza wyceny</a>.</p>
    <form data-contact-form data-kind="person" novalidate>
      <div class="grid2" style="gap:12px"><div class="f"><label for="c-name">Imię i nazwisko <span class="req">*</span></label><input class="in" id="c-name" name="name" required maxlength="140" autocomplete="name"></div><div class="f"><label for="c-phone">Telefon</label><input class="in" id="c-phone" name="phone" type="tel" maxlength="40" autocomplete="tel"></div></div>
      <div class="f"><label for="c-email">E-mail <span class="req">*</span></label><input class="in" id="c-email" name="email" type="email" required maxlength="160" autocomplete="email"></div>
      <div class="f"><label for="c-topic">Temat</label><select class="sel in" id="c-topic" name="topic"><option>Pytanie ogólne</option><option>Wycena usługi</option><option>Współpraca B2B</option><option>Reklamacja lub uwagi</option><option>Inne</option></select></div>
      <div class="f"><label for="c-msg">Wiadomość <span class="req">*</span></label><textarea class="ta" id="c-msg" name="message" required maxlength="5000"></textarea></div>
      <div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>
      <label class="check" style="margin-bottom:16px"><input type="checkbox" name="consent" required><span>Zgadzam się na kontakt w sprawie wiadomości. <a href="/polityka-prywatnosci.html">Polityka prywatności</a></span></label>
      <div class="form-msg"></div><button class="btn btn-mint" type="submit">Wyślij wiadomość</button>
    </form></div>
  <aside><div class="card"><div class="contact-list">
    <a href="tel:$TELH"><i class="fa-solid fa-phone"></i><span>$TEL<small>7 dni w tygodniu, 24 h</small></span></a>
    <a href="$WA" rel="noopener" target="_blank"><i class="fa-brands fa-whatsapp"></i><span>WhatsApp<small>Także zdjęcia i filmy</small></span></a>
    <a href="mailto:$MAIL"><i class="fa-regular fa-envelope"></i><span>$MAIL<small>Odpowiadamy w dzień roboczy</small></span></a>
    <a href="/obszar-dzialania.html"><i class="fa-solid fa-location-dot"></i><span>Słupsk i całe Pomorze<small>Nie mamy biura, dojeżdżamy do Ciebie</small></span></a></div></div>
    <div class="card"><h2 class="h3" style="font-size:17px;margin-bottom:8px">Dane firmy</h2><p class="muted small">Rev Serwis Kacper Taczała<br>NIP 8393269274 · REGON 545866163</p></div></aside>
</div></section>
};
  out('kontakt.html', page(path => 'kontakt.html', active => 'kontakt', title => 'Kontakt — telefon 735 396 534, WhatsApp, e-mail | RevSerwis',
    desc => 'Kontakt z RevSerwis: telefon 735 396 534, WhatsApp, kontakt@revserwis.pl. Dojeżdżamy do klienta: Słupsk, Pomorze i cała Polska. Wycena zlecenia do 24 h.', ld => [$crld, $ORG], body => $body));
}

# ------------------------------------------------------------------
# Wycena i panel klienta (powłoki — logika w assets/wycena13.js i assets/konto13.js)
# ------------------------------------------------------------------
{
  my $body = qq{<div class="wrap" id="quoteApp" style="padding:40px 32px 90px"><noscript><div class="alert err">Formularz wymaga JavaScriptu. Zadzwoń: $TEL albo napisz na WhatsApp.</div></noscript><div class="empty-box">Ładujemy formularz…</div></div>};
  out('wycena.html', page(path => 'wycena.html', active => '', title => 'Wycena zlecenia — odpowiedź do 24 h | RevSerwis',
    desc => 'Szczegółowa wycena przeprowadzki, opróżniania, transportu, odbioru odpadów, rozbiórek i przewozu osób. Opisz zlecenie, dokładną cenę wyślemy do 24 godzin.', body => $body,
    scripts => qq{<script src="/assets/quote-form.js?v=$VER" defer></script><script src="/assets/wycena13.js?v=$VER" defer></script>}));
  my $kbody = qq{<div id="kontoApp"><noscript><div class="wrap" style="padding:40px 0"><div class="alert err">Panel klienta wymaga JavaScriptu.</div></div></noscript></div>};
  out('konto.html', page(path => 'konto.html', active => '', noindex => 1, title => 'Panel klienta | RevSerwis', desc => 'Panel klienta RevSerwis: Twoje zlecenia, wyceny, terminy, zdjęcia i wiadomości. Logowanie numerem telefonu i hasłem.', body => $kbody,
    scripts => qq{<script src="/assets/konto13.js?v=$VER" defer></script>}));
}

# 404
out('404.html', page(path => '404.html', noindex => 1, active => '', title => 'Nie ma takiej strony | RevSerwis', desc => 'Nie znaleźliśmy tej strony.',
  body => qq{<section class="sec"><div class="wrap" style="max-width:760px"><h1 class="h1">Nie ma takiej strony</h1><p class="lead" style="margin:18px 0 28px">Mogła zostać przeniesiona po zmianach na stronie. Wybierz usługę albo wróć na stronę główną.</p><div class="ctas"><a class="btn btn-mint" href="/">Strona główna</a><a class="btn btn-ghost" href="/wycena.html">Wyceń zlecenie</a></div><div style="margin-top:40px">@{[ svc_rows() ]}</div></div></section>}));

# ------------------------------------------------------------------
# Szablon dla stron generowanych przez serwer (lib/seo): usługa × miasto, rzeczy, gminy.
# Ten sam nagłówek, stopka i style co strony statyczne — serwer wstawia treść w miejsca %%…%%.
# ------------------------------------------------------------------
{
  my $shell = head(path => '%%PATH%%', title => '%%TITLE%%', desc => '%%DESC%%', headx => '%%HEAD%%')
    . header('uslugi') . qq{<main id="tresc">%%BODY%%</main>\n} . footer();
  $shell =~ s#\Q$BASE/%%PATH%%\E#%%CANONICAL%%#g;
  my $dst = "$ROOT/lib/seo/shell.html";
  open my $h, '>:utf8', $dst or die "Nie mogę zapisać $dst: $!\n"; print $h $shell; close $h;
}

printf "RevSerwis: zapisano %d stron statycznych + szablon lib/seo/shell.html. Strony usług w miastach, rzeczy, gminy i sitemap.xml tworzy serwer.\n", scalar(keys %written);

# ------------------------------------------------------------------
# Polityka prywatności — treść z dotychczasowej strony (scripts/site-v13/polityka-zrodlo.html), w nowym wyglądzie
# ------------------------------------------------------------------
{
  my $src = slurp("$DIR/polityka-zrodlo.html"); utf8::decode($src);
  my ($main) = $src =~ m#<main[^>]*>(.*?)</main>#s;
  $main //= '';
  $main =~ s#<(script|style|svg)\b.*?</\1>##gs;
  $main =~ s#\s(class|style|data-[a-z-]+|aria-hidden)="[^"]*"##g;
  $main =~ s#<i\b[^>]*></i>##g;
  $main =~ s#</?(section|div|span)\b[^>]*>##g;
  $main =~ s#<h1>.*?</h1>##s;
  $main =~ s#\n\s*\n+#\n#g;
  $main =~ s#(outlet|powrot|abonamenty|partnerzy|kariera|newsletter)\.html#index.html#g;
  my ($cr, $crld) = crumbs(['Polityka prywatności', '']);
  out('polityka-prywatnosci.html', page(path => 'polityka-prywatnosci.html', active => '', title => 'Polityka prywatności | RevSerwis', desc => 'Polityka prywatności RevSerwis: administrator danych Rev Serwis Kacper Taczała, cele i podstawy przetwarzania, prawa osób, pliki cookies.', ld => [$crld],
    body => qq{$cr<section class="page-hero"><div class="wrap"><h1 class="h1">Polityka prywatności</h1></div></section><section class="sec tight" style="padding-top:40px"><div class="wrap"><div class="prose">$main</div></div></section>}));
  print "Polityka prywatności: przeniesiona do nowego wyglądu\n";
}
