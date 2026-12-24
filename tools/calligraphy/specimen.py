"""python specimen.py OUTDIR : review sheets, one HTML page per font (real shaping, so joins and swashes show)."""
import os, sys, pathlib
HERE = pathlib.Path(__file__).resolve().parent
T = {
    'swanloop': ('Happily Ever After', ['Eleanor & Benjamin', 'Together with their families', 'request the pleasure of your company', 'bowl oven work above wove brown vow', 'jazz quilt fizz gym psyche', 'Don’t stop, darling! “Yes?” (Maybe)']),
    'quillmere': ('The Quiet Garden~', ['Where the wild thyme blows', 'April come she will~', 'MENU  Soup & Bread  WINE LIST', 'jazz quilt fizz gym psyche vow', 'Don’t stop, darling! “Yes?” (Maybe)']),
    'ravenpsalm': ('Once Upon a Winter', ['Here beginneth the Tale', 'Diploma of Honour', 'Black Forest Brewery', 'jazz quilt fizz gym psyche vow', 'Don’t stop, darling! “Yes?” (Maybe)']),
}
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
for s, (big, lines) in T.items():
    f = (HERE / 'dist' / s / (s + '-400.woff2')).as_uri()
    rows = [('b', big)] + [('m', l) for l in lines] + [
        ('s', 'A B C D E F G H I J K L M'), ('s', 'N O P Q R S T U V W X Y Z'), ('s', 'a b c d e f g h i j k l m n o p q r s t u v w x y z'),
        ('s', '0123456789  $25 €30 £40 ¥50 ₹60 ¢ 5% ½ ¼ ¾ x² 7:30'), ('s', '. , : ; … ! ? ¡ ¿ ‘a’ “b” „c“ «d» ‹e› - – — _ ( ) [ ] { } / \\ | ¦'),
        ('s', '& @ # * + − × ÷ = ± < > ¬ ^ ~ ° § ¶ © ® ™ • · ¤ ª º'),
        ('s', 'à á â ã ä å ā ă ą ç ć č ď đ é ê ë ě ę ğ ģ í î ï ı ķ ľ ł ñ ň ő ø'), ('s', 'ř ş š ș ť ț ù ú û ü ů ű ų ý ÿ ž æ œ ß þ ð ŋ ħ ŧ ĳ µ ſ ĸ'),
        ('s', 'À É Î Õ Ü Å Č Ç Ğ Ķ Ľ Ł Ñ Ø Ř Š Ț Ž Æ Œ Þ Ð Ŋ Ħ Ŧ'), ('s', 'café naïve Zürich Łódź señor crème brûlée façade Dvořák')]
    css = "@font-face{font-family:F;src:url('%s')}body{margin:40px;font-family:F;color:#1a1420;background:#fff;width:1500px}div{white-space:nowrap}.b{font-size:150px;line-height:1.5}.m{font-size:72px;line-height:1.5}.s{font-size:46px;line-height:1.75}" % f
    esc = lambda x: x.replace('&', '&amp;').replace('<', '&lt;')
    (out / (s + '.html')).write_text('<!doctype html><meta charset=utf-8><style>%s</style>%s' % (css, ''.join('<div class=%s>%s</div>' % (c, esc(t)) for c, t in rows)), 'utf-8')
